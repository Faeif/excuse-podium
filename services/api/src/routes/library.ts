import { randomUUID } from 'node:crypto'
import {
  CastPose,
  type LibraryView,
  NewPicture,
  PICTURE_WIDTHS,
  type PlanLimits,
  readOwnAsset,
} from '@ep/contracts'
import type { Context, Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import type { Pool, PoolClient } from 'pg'
import { z } from 'zod'
import type { FileStore } from '../adapters/fileStore.ts'
import { withUserScope } from '../adapters/postgres.ts'
import {
  findOwn,
  type PictureData,
  publicOf,
  readPictureRow,
  removeFiles,
  uploadOf,
} from '../domain/ownPictures.ts'
import { readPicture } from '../domain/pictureFile.ts'
import { SlidingWindowLimiter } from '../domain/voice.ts'
import { AppError } from '../lib/errors.ts'

const MAX_PICTURE_BYTES = 12_000_000
const UPLOADS_PER_HOUR = 120
const HOUR_MS = 60 * 60_000
const KEPT_BY_BROWSERS = 'public, max-age=86400'
/** Its owner may still change it. */
const KEPT_SHORTLY = 'private, max-age=60'
const FILE = /^([a-z-]+)-(\d+)\.webp$/

interface Deps {
  pool: Pool | undefined
  files: FileStore | undefined
  getAuthUserId: ((req: Request) => Promise<string | null>) | undefined
  limitsOf: (user: string) => Promise<PlanLimits>
}

const uuid = (input: unknown) => {
  const parsed = z.uuid().safeParse(input)
  if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
  return parsed.data
}

const COUNT = `SELECT count(*)::int AS used FROM library_items, jsonb_object_keys(data->'files')
  WHERE user_id=$1 AND kind<>'move'`

async function listLibrary(db: PoolClient, user: string, limit: number): Promise<LibraryView> {
  const { rows } = await db.query(
    `SELECT id,kind,name,data FROM library_items WHERE user_id=$1 AND kind<>'move' ORDER BY created_at DESC`,
    [user],
  )
  const all = rows.map(readPictureRow)
  return {
    pictures: all
      .filter(({ poses }) => poses.includes('neutral'))
      .map(({ checked: _, files: __, ...picture }) => picture),
    used: all.reduce((sum, { poses }) => sum + poses.length, 0),
    limit,
  }
}

async function findPicture(db: PoolClient, user: string, id: string, lock = '') {
  const { rows } = await db.query(
    `SELECT id,kind,name,data FROM library_items WHERE id=$1 AND user_id=$2 AND kind<>'move' ${lock}`,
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
  const { artist, files, checked } = await findPicture(db, user, id, 'FOR UPDATE')
  // Published stories show it, and a change would go out to everyone unseen.
  if (checked.includes(pose)) throw new AppError(409, 'BAD_REQUEST')
  const { rows } = await db.query(COUNT, [user])
  if (!files[pose] && rows[0].used >= limit) throw new AppError(409, 'QUOTA_EXCEEDED')
  const data: PictureData = { artist, files: { ...files, [pose]: upload }, checked }
  await db.query('UPDATE library_items SET data=$3 WHERE id=$1 AND user_id=$2', [id, user, data])
  return files[pose]
}

export function registerLibraryRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  { pool, files, getAuthUserId, limitsOf }: Deps,
): void {
  const uploads = new SlidingWindowLimiter(UPLOADS_PER_HOUR, HOUR_MS)
  async function owner(c: Context) {
    const user = await getAuthUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool || !files) throw new AppError(503, 'INTERNAL_ERROR')
    const run = <T>(act: (db: PoolClient) => Promise<T>) => withUserScope(pool, user, act)
    return { user, files, run }
  }

  app.get('/api/library', async (c) => {
    const { user, run } = await owner(c)
    const { pictures } = await limitsOf(user)
    return c.json(await run((db) => listLibrary(db, user, pictures)))
  })

  app.post('/api/library/pictures', async (c) => {
    const { user, run } = await owner(c)
    const key = uuid(c.req.header('X-Idempotency-Key'))
    const parsed = NewPicture.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    if (!uploads.allow(user)) throw new AppError(429, 'RATE_LIMITED')
    const { kind, name, artist } = parsed.data
    const data: PictureData = { artist, files: {}, checked: [] }
    const { rows } = await run((db) =>
      db.query(
        `INSERT INTO library_items(user_id,request_key,kind,name,data) VALUES($1,$2,$3,$4,$5)
         ON CONFLICT(user_id,request_key) DO UPDATE SET name=library_items.name RETURNING id`,
        [user, key, kind, name, data],
      ),
    )
    return c.json({ id: rows[0].id }, 201)
  })

  app.put(
    '/api/library/pictures/:id/:pose',
    bodyLimit({
      maxSize: MAX_PICTURE_BYTES,
      onError: () => {
        throw new AppError(413, 'BAD_REQUEST')
      },
    }),
    async (c) => {
      const { user, files, run } = await owner(c)
      const id = uuid(c.req.param('id'))
      const pose = CastPose.safeParse(c.req.param('pose'))
      if (!pose.success) throw new AppError(400, 'BAD_REQUEST')
      if (!uploads.allow(user)) throw new AppError(429, 'RATE_LIMITED')
      const { kind } = await run((db) => findPicture(db, user, id))
      if (kind === 'place' && pose.data !== 'neutral') throw new AppError(400, 'BAD_REQUEST')
      const drawn = await readPicture(new Uint8Array(await c.req.arrayBuffer()), kind)
      if (!drawn) throw new AppError(422, 'BAD_REQUEST')
      const { pictures } = await limitsOf(user)
      const upload = randomUUID()
      // The files first: a note about a file that is missing would show a hole on the stage.
      await Promise.all(
        [...drawn].map(([width, file]) => files.save(uploadOf(id, upload, width), file)),
      )
      const keep = { id, pose: pose.data, upload, limit: pictures }
      const old = await run((db) => setUpload(db, user, keep)).catch(async (error) => {
        await Promise.all(
          [...drawn.keys()].map((width) => files.remove(uploadOf(id, upload, width))),
        )
        throw error
      })
      if (old)
        await Promise.all([...drawn.keys()].map((width) => files.remove(uploadOf(id, old, width))))
      return c.body(null, 204)
    },
  )

  app.delete('/api/library/pictures/:id', async (c) => {
    const { user, files, run } = await owner(c)
    const id = uuid(c.req.param('id'))
    const isSure = c.req.query('sure') === '1'
    const { picture, usedIn } = await run(async (db) => {
      const picture = await findPicture(db, user, id, 'FOR UPDATE')
      const { rows } = await db.query<{ title: string }>(
        `SELECT s.draft->>'title' AS title FROM created_stories s
         LEFT JOIN created_story_versions v ON v.slug=s.slug AND v.version=s.version
         WHERE s.author_id=$1 AND (strpos(s.draft::text,$2)>0 OR strpos(v.story::text,$2)>0)
         ORDER BY s.updated_at DESC`,
        [user, `own.${id.replaceAll('-', '')}`],
      )
      const usedIn = rows.map(({ title }) => title)
      if (usedIn.length === 0 || isSure)
        await db.query('DELETE FROM library_items WHERE id=$1 AND user_id=$2', [id, user])
      return { picture, usedIn }
    })
    if (usedIn.length > 0 && !isSure) return c.json({ usedIn }, 409)
    await removeFiles(files, picture)
    return c.body(null, 204)
  })

  /** What the owner sees before anything is published. */
  async function readUpload(req: Request, id: string, pose: CastPose, width: number) {
    const user = await getAuthUserId?.(req)
    if (!user || !pool || !files) return null
    const [own] = await withUserScope(pool, user, (db) => findOwn(db, user, [id]))
    const upload = own?.files[pose] ?? own?.files.neutral
    return upload ? files.read(uploadOf(id, upload, width)) : null
  }

  /** Whoever knows the address of a published picture may see it; it cannot be guessed. */
  app.get('/api/pictures/:id/:file', async (c) => {
    if (!files) throw new AppError(404, 'NOT_FOUND')
    const own = readOwnAsset(`own.${c.req.param('id')}`)
    const [, name, size] = FILE.exec(c.req.param('file')) ?? []
    const pose = CastPose.safeParse(name)
    const width = Number(size)
    if (!own || !pose.success || !PICTURE_WIDTHS.place.some((known) => known === width))
      throw new AppError(404, 'NOT_FOUND')
    const exact = await files.read(publicOf(own.id, pose.data, width))
    const file =
      exact ??
      (await readUpload(c.req.raw, own.id, pose.data, width)) ??
      // A character drawn only once keeps that face, whatever the script asks for.
      (await files.read(publicOf(own.id, 'neutral', width)))
    if (!file) throw new AppError(404, 'NOT_FOUND')
    c.header('Content-Type', 'image/webp')
    c.header('Cache-Control', exact ? KEPT_BY_BROWSERS : KEPT_SHORTLY)
    return c.body(file)
  })
}
