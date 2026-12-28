import {
  CAST_POSES,
  CastPose,
  type CreatedStory,
  OwnPicture,
  ownPicturesIn,
  PICTURE_WIDTHS,
  PictureKind,
  PictureRecipe,
} from '@ep/contracts'
import { loadPictureCheckPrompt } from '@ep/scenarios'
import type { Pool, PoolClient } from 'pg'
import { z } from 'zod'
import type { FileStore } from '../adapters/fileStore.ts'
import { withUserScope } from '../adapters/postgres.ts'
import type { ApiEnv } from '../lib/env.ts'
import { AppError } from '../lib/errors.ts'
import { askAi } from './aiWriter.ts'
import type { OwnThings } from './making.ts'
import { listClips } from './ownClips.ts'

export const PictureData = z.strictObject({
  artist: z.string(),
  /** Which upload each expression shows. An upload never changes, so what was checked stays checked. */
  files: z.partialRecord(CastPose, z.uuid()),
  /** Expressions that passed the check, and have a copy everyone can see. */
  checked: z.array(CastPose),
  isDrawn: z.boolean().default(false),
  isStyle: z.boolean().default(false),
  recipe: PictureRecipe.nullable().default(null),
})
export type PictureData = z.infer<typeof PictureData>

/** Only its owner sees an upload. */
export const uploadOf = (id: string, upload: string, width: number) =>
  `own/${id}/${upload}-${width}.webp`
/** The copy of what passed the check. */
export const publicOf = (id: string, pose: CastPose, width: number) =>
  `own/${id}/out/${pose}-${width}.webp`

export function readPictureRow(row: Record<string, unknown>) {
  const { files, checked, ...data } = PictureData.parse(row.data)
  const picture = OwnPicture.parse({
    id: row.id,
    kind: PictureKind.parse(row.kind),
    name: row.name,
    ...data,
    poses: CAST_POSES.filter((pose) => files[pose]),
  })
  return { ...picture, files, checked }
}

/** Everything somebody brought that can be shown, newest first. */
export async function listOwn(db: PoolClient, user: string) {
  const { rows } = await db.query(
    `SELECT id,kind,name,data FROM library_items WHERE user_id=$1 AND kind IN ('character','place') ORDER BY created_at DESC`,
    [user],
  )
  return rows.map(readPictureRow).filter(({ poses }) => poses.includes('neutral'))
}

/** What a story of theirs can show, besides the pictures of the game. */
export const listOwnThings = async (db: PoolClient, user: string): Promise<OwnThings> => ({
  pictures: (await listOwn(db, user)).map(({ files: _, checked: __, ...picture }) => picture),
  clips: await listClips(db, user),
})

/** Those of these pictures that are theirs and can be shown. */
export async function findOwn(db: PoolClient, user: string, ids: readonly string[]) {
  if (ids.length === 0) return []
  const { rows } = await db.query(
    `SELECT id,kind,name,data FROM library_items WHERE user_id=$1 AND id=ANY($2::uuid[]) AND kind IN ('character','place')`,
    [user, ids],
  )
  return rows.map(readPictureRow).filter(({ poses }) => poses.includes('neutral'))
}

/** Files that are gone already are no problem; a file that stays behind is only unused. */
export function removeFiles(store: FileStore, picture: ReturnType<typeof readPictureRow>) {
  const { id, kind, files } = picture
  const names = PICTURE_WIDTHS[kind].flatMap((width) => [
    ...Object.values(files).map((upload) => uploadOf(id, upload, width)),
    // All of them: a copy can be out before it is noted as checked.
    ...CAST_POSES.map((pose) => publicOf(id, pose, width)),
  ])
  return Promise.all(names.map((name) => store.remove(name)))
}

const Verdict = z.object({
  refuse: z.enum(['sexual', 'minor', 'gore', 'real-person', 'hate']).nullable(),
})
const LOOK_AT_ONCE = 4

interface Check {
  pool: Pool
  files: FileStore | undefined
  env: ApiEnv
  fetchFn?: typeof fetch | undefined
  onFailure: (reason: string) => void
}

/** Nothing when no AI answered. */
export async function lookAt(
  { env, fetchFn, onFailure }: Pick<Check, 'env' | 'fetchFn' | 'onFailure'>,
  picture: Uint8Array,
) {
  const prompt = loadPictureCheckPrompt()
  return askAi({
    env,
    onFailure,
    ...(fetchFn && { fetchFn }),
    prompt,
    messages: { system: prompt.system.join('\n'), user: 'The picture to check.', picture },
    read: (json) => Verdict.parse(json),
  })
}

interface Unseen {
  id: string
  kind: PictureKind
  pose: CastPose
  upload: string
}

async function readBytes(store: FileStore | undefined, name: string) {
  const file = await store?.read(name)
  if (!file) throw new AppError(422, 'PICTURE_GONE')
  return new Uint8Array(await new Response(file).arrayBuffer())
}

/** Has one picture looked at, and copies it to where everyone can see it. */
async function letOut(check: Check, { id, kind, pose, upload }: Unseen) {
  const [small, ...larger] = PICTURE_WIDTHS[kind]
  const verdict = await lookAt(check, await readBytes(check.files, uploadOf(id, upload, small)))
  // Unlike words, there is no simpler check to fall back on when no AI answers.
  if (!verdict) throw new AppError(503, 'INTERNAL_ERROR')
  if (verdict.refuse) throw new AppError(422, 'CONTENT_REFUSED')
  for (const width of [small, ...larger]) {
    const bytes = await readBytes(check.files, uploadOf(id, upload, width))
    await check.files?.save(publicOf(id, pose, width), bytes)
  }
}

/** Notes it only for the upload that was checked: another may have come in since. */
const noteChecked = (pool: Pool, user: string, { id, pose, upload }: Unseen) =>
  withUserScope(pool, user, (db) =>
    db.query(
      `UPDATE library_items SET data=jsonb_set(data,'{checked}',data->'checked'||to_jsonb($3::text))
       WHERE id=$1 AND user_id=$2 AND data->'files'->>$3=$4 AND NOT data->'checked' ? $3`,
      [id, user, pose, upload],
    ),
  )

/** Lets the pictures of a story out to everyone, and says who drew them. */
export async function clearPictures(
  check: Check,
  user: string,
  story: CreatedStory,
): Promise<string[]> {
  const ids = ownPicturesIn(story)
  if (ids.length === 0) return []
  const own = await withUserScope(check.pool, user, (db) => findOwn(db, user, ids))
  if (own.length < ids.length) throw new AppError(422, 'PICTURE_GONE')
  const unseen = own.flatMap(({ id, kind, files, checked }) =>
    CAST_POSES.flatMap((pose): Unseen[] => {
      const upload = files[pose]
      return upload && !checked.includes(pose) ? [{ id, kind, pose, upload }] : []
    }),
  )
  for (let i = 0; i < unseen.length; i += LOOK_AT_ONCE) {
    await Promise.all(
      unseen.slice(i, i + LOOK_AT_ONCE).map(async (one) => {
        await letOut(check, one)
        await noteChecked(check.pool, user, one)
      }),
    )
  }
  return [...new Set(own.flatMap(({ artist }) => artist || []))]
}
