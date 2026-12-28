import {
  CastPose,
  clipName,
  KeptEffect,
  type LibraryView,
  NewEffect,
  NewMove,
  NewPicture,
  OwnClip,
  OwnMove,
  PICTURE_WIDTHS,
  type PlanLimits,
  readClipName,
  readOwnAsset,
  StyleChoice,
} from '@ep/contracts'
import type { Context, Hono } from 'hono'
import type { Pool, PoolClient } from 'pg'
import { z } from 'zod'
import {
  enforceLimit,
  InMemoryRateLimiterStore,
  type RateLimiterStore,
} from '../adapters/distributedLimits.ts'
import type { FileStore } from '../adapters/fileStore.ts'
import { withUserScope } from '../adapters/postgres.ts'
import { filmOf, findClips, publicFilmOf, removeFilm } from '../domain/ownClips.ts'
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
import { AppError } from '../lib/errors.ts'

const MAX_PICTURE_BYTES = 12_000_000
const UPLOADS_PER_HOUR = 120
const HOUR_MS = 60 * 60_000
const KEPT_BY_BROWSERS = 'public, max-age=86400'
/** Its owner may still change it. */
const KEPT_SHORTLY = 'private, max-age=60'
/** What people make here, apart from pictures. */
const MADE = { move: NewMove, effect: NewEffect } as const
type Made = keyof typeof MADE
const FILE = /^([a-z-]+)-(\d+)\.webp$/

interface Deps {
  pool: Pool | undefined
  files: FileStore | undefined
  getAuthUserId: ((req: Request) => Promise<string | null>) | undefined
  limitsOf: (user: string) => Promise<PlanLimits>
  rateLimiter?: RateLimiterStore | undefined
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
  const { rows } = await db.query(
    `SELECT id,kind,name,data FROM library_items WHERE user_id=$1 AND kind IN ('move','effect','clip')
     ORDER BY created_at DESC`,
    [user],
  )
  const kept = (kind: Made | 'clip') =>
    rows.filter((row) => row.kind === kind).map(({ id, name, data }) => ({ id, name, ...data }))
  return {
    pictures: own.map(({ checked: _, files: __, ...picture }) => picture),
    moves: kept('move').map((move) => OwnMove.parse(move)),
    effects: kept('effect').map((effect) => KeptEffect.parse(effect)),
    clips: kept('clip').map(({ id, name }) => OwnClip.parse({ id, name })),
    used: count[0].used,
    limit,
    styles,
  }
}

/** The stories that show this picture or clip, as a draft or for everyone. */
async function storiesWith(db: PoolClient, user: string, name: string) {
  const { rows } = await db.query<{ title: string }>(
    `SELECT s.draft->>'title' AS title FROM created_stories s
     LEFT JOIN created_story_versions v ON v.slug=s.slug AND v.version=s.version
     WHERE s.author_id=$1 AND (strpos(s.draft::text,$2)>0 OR strpos(v.story::text,$2)>0)
     ORDER BY s.updated_at DESC`,
    [user, name],
  )
  return rows.map(({ title }) => title)
}

/** Saving the same one again after a lost answer keeps one. */
async function addMade(
  db: PoolClient,
  user: string,
  key: string,
  { kind, item, limit }: { kind: Made; item: NewMove | NewEffect; limit: number },
) {
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,3))', [user])
  const { rows: kept } = await db.query(
    'SELECT id,request_key FROM library_items WHERE user_id=$1 AND kind=$2',
    [user, kind],
  )
  const prior = kept.find(({ request_key }) => request_key === key)
  if (prior) return prior.id as string
  if (kept.length >= limit) throw new AppError(409, 'QUOTA_EXCEEDED')
  const { name, ...data } = item
  const { rows } = await db.query(
    `INSERT INTO library_items(user_id,request_key,kind,name,data) VALUES($1,$2,$3,$4,$5) RETURNING id`,
    [user, key, kind, name, data],
  )
  return rows[0].id as string
}

export function registerLibraryRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  { pool, files, getAuthUserId, limitsOf, rateLimiter: providedLimiter }: Deps,
): void {
  const rateLimiter = providedLimiter ?? new InMemoryRateLimiterStore()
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
    await enforceLimit(rateLimiter, 'library-upload', user, UPLOADS_PER_HOUR, HOUR_MS)
    const { kind, name, artist } = parsed.data
    const data: PictureData = {
      artist,
      files: {},
      checked: [],
      isDrawn: false,
      isStyle: false,
      recipe: null,
    }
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

  app.put('/api/library/pictures/:id/:pose', async (c) => {
    const { user, files, run } = await owner(c)
    const id = uuid(c.req.param('id'))
    const pose = CastPose.safeParse(c.req.param('pose'))
    if (!pose.success) throw new AppError(400, 'BAD_REQUEST')
    await enforceLimit(rateLimiter, 'library-upload', user, UPLOADS_PER_HOUR, HOUR_MS)
    const { kind } = await run((db) => findPicture(db, user, id))
    if (kind === 'place' && pose.data !== 'neutral') throw new AppError(400, 'BAD_REQUEST')

    const declaredSize = Number(c.req.header('content-length'))
    if (Number.isFinite(declaredSize) && declaredSize > MAX_PICTURE_BYTES) {
      throw new AppError(413, 'BAD_REQUEST')
    }
    const reader = c.req.raw.body?.getReader()
    if (!reader) throw new AppError(400, 'BAD_REQUEST')
    const chunks: Uint8Array[] = []
    let size = 0
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > MAX_PICTURE_BYTES) {
        await reader.cancel()
        throw new AppError(413, 'BAD_REQUEST')
      }
      chunks.push(value)
    }
    const drawn = await readPicture(new Uint8Array(Buffer.concat(chunks)), kind)
    if (!drawn) throw new AppError(422, 'BAD_REQUEST')
    const { pictures } = await limitsOf(user)
    await keepPicture({ files, run }, user, { id, pose: pose.data, drawn, limit: pictures })
    return c.body(null, 204)
  })

  app.delete('/api/library/pictures/:id', async (c) => {
    const { user, files, run } = await owner(c)
    const id = uuid(c.req.param('id'))
    const isSure = c.req.query('sure') === '1'
    const { picture, usedIn } = await run(async (db) => {
      const picture = await findPicture(db, user, id, 'FOR UPDATE')
      const usedIn = await storiesWith(db, user, `own.${id.replaceAll('-', '')}`)
      if (usedIn.length === 0 || isSure)
        await db.query('DELETE FROM library_items WHERE id=$1 AND user_id=$2', [id, user])
      return { picture, usedIn }
    })
    if (usedIn.length > 0 && !isSure) return c.json({ usedIn }, 409)
    await removeFiles(files, picture)
    return c.body(null, 204)
  })

  app.delete('/api/library/clips/:id', async (c) => {
    const { user, files, run } = await owner(c)
    const id = uuid(c.req.param('id'))
    const isSure = c.req.query('sure') === '1'
    const usedIn = await run(async (db) => {
      if (!(await findClips(db, user, [id]))[0]) throw new AppError(404, 'NOT_FOUND')
      const usedIn = await storiesWith(db, user, clipName(id))
      if (usedIn.length === 0 || isSure)
        await db.query('DELETE FROM library_items WHERE id=$1 AND user_id=$2', [id, user])
      return usedIn
    })
    if (usedIn.length > 0 && !isSure) return c.json({ usedIn }, 409)
    await removeFilm(files, id)
    return c.body(null, 204)
  })

  /** Whoever knows the address of a published clip may see it; it cannot be guessed. */
  app.get('/api/clips/:file', async (c) => {
    const id = readClipName(`clip.${c.req.param('file').replace(/\.mp4$/, '')}`)
    if (!id || !files) throw new AppError(404, 'NOT_FOUND')
    const exact = await files.read(publicFilmOf(id))
    const user = exact ? null : await getAuthUserId?.(c.req.raw)
    const isTheirs =
      user &&
      pool &&
      (await withUserScope(pool, user, (db) => findClips(db, user, [id]))).length > 0
    const file = exact ?? (isTheirs ? await files.read(filmOf(id)) : null)
    if (!file) throw new AppError(404, 'NOT_FOUND')
    c.header('Content-Type', 'video/mp4')
    c.header('Cache-Control', exact ? KEPT_BY_BROWSERS : KEPT_SHORTLY)
    return c.body(file)
  })

  for (const [kind, shape] of Object.entries(MADE) as [Made, (typeof MADE)[Made]][]) {
    app.post(`/api/library/${kind}s`, async (c) => {
      const { user, run } = await owner(c)
      const key = uuid(c.req.header('X-Idempotency-Key'))
      const parsed = shape.safeParse(await c.req.json().catch(() => null))
      if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
      const { moves: limit } = await limitsOf(user)
      const id = await run((db) => addMade(db, user, key, { kind, item: parsed.data, limit }))
      return c.json({ id }, 201)
    })

    /** Stories it was used in have a copy of their own. */
    app.delete(`/api/library/${kind}s/:id`, async (c) => {
      const { user, run } = await owner(c)
      const id = uuid(c.req.param('id'))
      await run((db) =>
        db.query('DELETE FROM library_items WHERE id=$1 AND user_id=$2 AND kind=$3', [
          id,
          user,
          kind,
        ]),
      )
      return c.body(null, 204)
    })
  }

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
