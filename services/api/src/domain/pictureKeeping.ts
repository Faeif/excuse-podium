import { randomUUID } from 'node:crypto'
import type { CastPose } from '@ep/contracts'
import type { PoolClient } from 'pg'
import type { FileStore } from '../adapters/fileStore.ts'
import { AppError } from '../lib/errors.ts'
import { readPictureRow, uploadOf } from './ownPictures.ts'

/** Every expression takes one place, and so does a clip. */
export const COUNT_PICTURES = `SELECT coalesce(sum(CASE WHEN kind='clip' THEN 1
  ELSE (SELECT count(*) FROM jsonb_object_keys(data->'files')) END),0)::int AS used
  FROM library_items WHERE user_id=$1 AND kind IN ('character','place','clip')`

export async function findPicture(db: PoolClient, user: string, id: string, lock = '') {
  const { rows } = await db.query(
    `SELECT id,kind,name,data FROM library_items WHERE id=$1 AND user_id=$2 AND kind IN ('character','place') ${lock}`,
    [id, user],
  )
  if (!rows[0]) throw new AppError(404, 'NOT_FOUND')
  return readPictureRow(rows[0])
}

/** Shows this upload for an expression from now on, and says which one it replaced. */
async function setUpload(
  db: PoolClient,
  user: string,
  { id, pose, upload, limit }: { id: string; pose: CastPose; upload: string; limit: number },
) {
  // Counted under a lock, so two uploads cannot share the last place.
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,3))', [user])
  const { files, ...rest } = await findPicture(db, user, id, 'FOR UPDATE')
  // Published stories show it, and a change would go out to everyone unseen.
  if (rest.checked.includes(pose)) throw new AppError(409, 'BAD_REQUEST')
  const { rows } = await db.query(COUNT_PICTURES, [user])
  if (!files[pose] && rows[0].used >= limit) throw new AppError(409, 'QUOTA_EXCEEDED')
  await db.query(
    `UPDATE library_items SET data=jsonb_set(data,ARRAY['files',$3::text],to_jsonb($4::text)) WHERE id=$1 AND user_id=$2`,
    [id, user, pose, upload],
  )
  return files[pose]
}

/** Lets the AI see a picture as the way to draw, or no longer. */
export async function setStyle(
  db: PoolClient,
  user: string,
  { id, isStyle, limit }: { id: string; isStyle: boolean; limit: number },
) {
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,3))', [user])
  await findPicture(db, user, id, 'FOR UPDATE')
  if (isStyle) {
    if (limit === 0) throw new AppError(403, 'FORBIDDEN')
    const { rows } = await db.query(
      `SELECT count(*)::int AS used FROM library_items
       WHERE user_id=$1 AND id<>$2 AND data->>'isStyle'='true'`,
      [user, id],
    )
    if (rows[0].used >= limit) throw new AppError(409, 'QUOTA_EXCEEDED')
  }
  await db.query(
    `UPDATE library_items SET data=jsonb_set(data,'{isStyle}',to_jsonb($3::boolean)) WHERE id=$1 AND user_id=$2`,
    [id, user, isStyle],
  )
}

interface Keeper {
  files: FileStore
  run: <T>(act: (db: PoolClient) => Promise<T>) => Promise<T>
}

interface NewDrawing {
  id: string
  pose: CastPose
  /** By width. */
  drawn: Map<number, Uint8Array<ArrayBuffer>>
  limit: number
  /** Runs in the same step, for a picture that is not in the library yet. */
  first?: (db: PoolClient) => Promise<unknown>
}

/** Shows this drawing for an expression from now on, in place of the one before. */
export async function keepPicture(
  { files, run }: Keeper,
  user: string,
  { id, pose, drawn, limit, first }: NewDrawing,
): Promise<void> {
  const upload = randomUUID()
  const remove = (which: string) =>
    Promise.all([...drawn.keys()].map((width) => files.remove(uploadOf(id, which, width))))
  // The files first: a note about a file that is missing would show a hole on the stage.
  await Promise.all(
    [...drawn].map(([width, file]) => files.save(uploadOf(id, upload, width), file)),
  )
  const old = await run(async (db) => {
    await first?.(db)
    return setUpload(db, user, { id, pose, upload, limit })
  }).catch(async (error) => {
    await remove(upload)
    throw error
  })
  if (old) await remove(old)
}
