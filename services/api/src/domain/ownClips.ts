import { type CreatedStory, clipsIn, OwnClip } from '@ep/contracts'
import { loadClipCheckPrompt } from '@ep/scenarios'
import type { Pool, PoolClient } from 'pg'
import { z } from 'zod'
import type { FileStore } from '../adapters/fileStore.ts'
import { withUserScope } from '../adapters/postgres.ts'
import type { ApiEnv } from '../lib/env.ts'
import { AppError } from '../lib/errors.ts'
import { askAi } from './aiWriter.ts'

/** What becomes of a clip once it is filmed. The film itself never changes. */
const ClipData = z.strictObject({
  /** The AI saw nothing wrong with it. */
  isChecked: z.boolean(),
  /** There is a copy everyone can see. */
  isOut: z.boolean(),
})
export type ClipData = z.infer<typeof ClipData>

/** Only its owner sees this one. */
export const filmOf = (id: string) => `own/${id}/film.mp4`
/** The copy of what passed the check. */
export const publicFilmOf = (id: string) => `own/${id}/out/film.mp4`

export async function findClips(db: PoolClient, user: string, ids: readonly string[]) {
  if (ids.length === 0) return []
  const { rows } = await db.query(
    `SELECT id,data FROM library_items WHERE user_id=$1 AND id=ANY($2::uuid[]) AND kind='clip'`,
    [user, ids],
  )
  return rows.map(({ id, data }) => ({ id: id as string, ...ClipData.parse(data) }))
}

export async function listClips(db: PoolClient, user: string): Promise<OwnClip[]> {
  const { rows } = await db.query(
    `SELECT id,name FROM library_items WHERE user_id=$1 AND kind='clip' ORDER BY created_at DESC`,
    [user],
  )
  return rows.map((row) => OwnClip.parse(row))
}

export const removeFilm = (files: FileStore, id: string) =>
  Promise.all([files.remove(filmOf(id)), files.remove(publicFilmOf(id))])

const Verdict = z.object({
  refuse: z.enum(['sexual', 'minor', 'gore', 'real-person', 'hate', 'flashing']).nullable(),
})

interface Watch {
  env: ApiEnv
  fetchFn?: typeof fetch | undefined
  onFailure: (reason: string) => void
}

/** Nothing when no AI answered. */
export function watchClip({ env, fetchFn, onFailure }: Watch, film: Uint8Array) {
  const prompt = loadClipCheckPrompt()
  return askAi({
    env,
    onFailure,
    ...(fetchFn && { fetchFn }),
    prompt,
    messages: { system: prompt.system.join('\n'), user: 'The clip to check.', film },
    read: (json) => Verdict.parse(json),
  })
}

interface Check extends Watch {
  pool: Pool
  files: FileStore | undefined
}

async function letOut(check: Check, id: string, isChecked: boolean) {
  const film = await check.files?.read(filmOf(id))
  if (!film) throw new AppError(422, 'PICTURE_GONE')
  const bytes = new Uint8Array(await new Response(film).arrayBuffer())
  if (!isChecked) {
    const verdict = await watchClip(check, bytes)
    // Nothing simpler can watch a film, so without an answer it stays private.
    if (!verdict) throw new AppError(503, 'INTERNAL_ERROR')
    if (verdict.refuse) throw new AppError(422, 'CONTENT_REFUSED')
  }
  await check.files?.save(publicFilmOf(id), bytes)
}

/** Lets the clips of a story out to everyone. */
export async function clearClips(check: Check, user: string, story: CreatedStory): Promise<void> {
  const ids = clipsIn(story)
  if (ids.length === 0) return
  const clips = await withUserScope(check.pool, user, (db) => findClips(db, user, ids))
  if (clips.length < ids.length) throw new AppError(422, 'PICTURE_GONE')
  for (const { id, isChecked, isOut } of clips) {
    if (isOut) continue
    await letOut(check, id, isChecked)
    const data: ClipData = { isChecked: true, isOut: true }
    await withUserScope(check.pool, user, (db) =>
      db.query('UPDATE library_items SET data=$3 WHERE id=$1 AND user_id=$2', [id, user, data]),
    )
  }
}
