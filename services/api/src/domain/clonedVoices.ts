import { voicesIn } from '@ep/contracts'
import type { Pool, PoolClient } from 'pg'
import type { FileStore } from '../adapters/fileStore.ts'
import { withUserScope } from '../adapters/postgres.ts'
import { AppError } from '../lib/errors.ts'
import { clonedVoiceShelf } from './soloVoice.ts'
import { deleteSonioxClonedVoice } from './voiceClone.ts'

/** Those of these voices that are theirs and can speak. */
export async function findClonedVoices(db: PoolClient, user: string, ids: readonly string[]) {
  if (ids.length === 0) return []
  const { rows } = await db.query<{ voice_id: string }>(
    `SELECT voice_id FROM cloned_voices WHERE user_id=$1 AND voice_id=ANY($2) AND status<>'failed'`,
    [user, ids],
  )
  return rows.map(({ voice_id }) => voice_id)
}

/** The cloned voices a story may speak with: only those of whoever wrote it. */
export async function voicesFor(
  pool: Pool,
  user: string,
  cast: Parameters<typeof voicesIn>[0],
): Promise<string[]> {
  const ids = voicesIn(cast)
  if (ids.length === 0) return []
  return withUserScope(pool, user, (db) => findClonedVoices(db, user, ids))
}

export interface VoiceKeeper {
  sonioxApiKey?: string | undefined
  files?: Pick<FileStore, 'removeAll'> | undefined
  fetchFn?: typeof fetch | undefined
}

/** Deletes a cloned voice where it was made, and every line it has spoken. Safe to repeat. */
export async function forgetVoice(voiceId: string, { sonioxApiKey, files, fetchFn }: VoiceKeeper) {
  if (sonioxApiKey) {
    const isGone = await deleteSonioxClonedVoice({ sonioxApiKey, voiceId, fetchFn })
    if (!isGone) throw new AppError(502, 'INTERNAL_ERROR')
  }
  await files?.removeAll(clonedVoiceShelf(voiceId))
}
