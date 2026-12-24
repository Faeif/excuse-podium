import {
  CastPose,
  type LibraryView,
  NewMove,
  NewPicture,
  OwnMove,
  PICTURE_WIDTHS,
  type PlanLimits,
  readOwnAsset,
  StyleChoice,
} from '@ep/contracts'
import type { Context, Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import type { Pool, PoolClient } from 'pg'
import { z } from 'zod'
import type { FileStore } from '../adapters/fileStore.ts'
import { withUserScope } from '../adapters/postgres.ts'
import {
  findOwn,
  listOwn,
  type PictureData,
  publicOf,
  removeFiles,
  uploadOf,
} from '../domain/ownPictures.ts'
import { readPicture } from '../domain/pictureFile.ts'
import { COUNT_PICTURES, findPicture, keepPicture, setStyle } from '../domain/pictureKeeping.ts'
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

async function listLibrary(
  db: PoolClient,
  user: string,
  { pictures: limit, styles }: PlanLimits,
): Promise<LibraryView> {
  const own = await listOwn(db, user)
  const { rows: count } = await db.query(COUNT_PICTURES, [user])
  const { rows: moves } = await db.query(
    `SELECT id,name,data FROM library_items WHERE user_id=$1 AND kind='move' ORDER BY created_at DESC`,
    [user],
  )
  return {
    pictures: own.map(({ checked: _, files: __, ...picture }) => picture),
    moves: moves.map(({ id, name, data }) => OwnMove.parse({ id, name, ...data })),
    used: count[0].used,
    limit,
    styles,
  }
}

/** Saving the same move again after a lost answer keeps one. */
async function addMove(db: PoolClient, user: string, key: string, move: NewMove, limit: number) {
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,3))', [user])
  const { rows: kept } = await db.query(
    `SELECT id,request_key FROM library_items WHERE user_id=$1 AND kind='move'`,
    [user],
  )
  const prior = kept.find(({ request_key }) => request_key === key)
  if (prior) return prior.id as string
  if (kept.length >= limit) throw new AppError(409, 'QUOTA_EXCEEDED')
  const { name, ...data } = move
  const { rows } = await db.query(
    `INSERT INTO library_items(user_id,request_key,kind,name,data) VALUES($1,$2,'move',$3,$4) RETURNING id`,
    [user, key, name, data],
  )
  return rows[0].id as string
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
    const limits = await limitsOf(user)
    return c.json(await run((db) => listLibrary(db, user, limits)))
  })

  app.post('/api/library/pictures', async (c) => {
    const { user, run } = await owner(c)
    const key = uuid(c.req.header('X-Idempotency-Key'))
    const parsed = NewPicture.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    if (!uploads.allow(user)) throw new AppError(429, 'RATE_LIMITED')
    const { kind, name, artist } = parsed.data
    const data: PictureData = { artist, files: {}, checked: [], isDrawn: false, isStyle: false }
    const { rows } = await run((db) =>
      db.query(
        `INSERT INTO library_items(user_id,request_key,kind,name,data) VALUES($1,$2,$3,$4,$5)
         ON CONFLICT(user_id,request_key) DO UPDATE SET name=library_items.name RETURNING id`,
        [user, key, kind, name, data],
      ),
    )
    return c.json({ id: rows[0].id }, 201)
  })

  app.put('/api/library/pictures/:id/style', async (c) => {
    const { user, run } = await owner(c)
    const id = uuid(c.req.param('id'))
    const parsed = StyleChoice.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    const { styles: limit } = await limitsOf(user)
    await run((db) => setStyle(db, user, { id, limit, ...parsed.data }))
    return c.body(null, 204)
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
      await keepPicture({ files, run }, user, { id, pose: pose.data, drawn, limit: pictures })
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

  app.post('/api/library/moves', async (c) => {
    const { user, run } = await owner(c)
    const key = uuid(c.req.header('X-Idempotency-Key'))
    const parsed = NewMove.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    const { moves } = await limitsOf(user)
    return c.json({ id: await run((db) => addMove(db, user, key, parsed.data, moves)) }, 201)
  })

  /** Lines it was used on have a copy of their own. */
  app.delete('/api/library/moves/:id', async (c) => {
    const { user, run } = await owner(c)
    const id = uuid(c.req.param('id'))
    await run((db) =>
      db.query("DELETE FROM library_items WHERE id=$1 AND user_id=$2 AND kind='move'", [id, user]),
    )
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
