import {
  CreatedStory,
  DRAFT_VERSION,
  findStoryProblems,
  type SavedStory,
  type StoryCard,
  type StoryPoster,
} from '@ep/contracts'
import type { Context, Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import type { Pool, PoolClient } from 'pg'
import { z } from 'zod'
import { withUserScope } from '../adapters/postgres.ts'
import { checkSafeText } from '../domain/textSafety.ts'
import { AppError } from '../lib/errors.ts'
import type { AccountRouteDeps } from './account.ts'

export const MAX_STORIES_PER_USER = 50
/** Older versions go, and only someone who stopped halfway through one of them has to start over. */
const VERSIONS_KEPT = 20
const MAX_STORY_BYTES = 1_000_000

const uuid = (input: unknown) => {
  const parsed = z.uuid().safeParse(input)
  if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
  return parsed.data
}

const savedStory = (row: Record<string, unknown>): SavedStory => ({
  id: row.id as string,
  slug: row.slug as string,
  draft: CreatedStory.parse(row.draft),
  finished: row.finished as boolean,
  version: row.version as number | null,
})

async function readStory(c: Context): Promise<CreatedStory> {
  const story = CreatedStory.safeParse(await c.req.json().catch(() => null))
  if (!story.success) throw new AppError(400, 'BAD_REQUEST')
  if (checkSafeText(JSON.stringify(story.data))) throw new AppError(422, 'BAD_REQUEST')
  return story.data
}

async function addStory(db: PoolClient, user: string, key: string, draft: CreatedStory) {
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,2))', [user])
  const prior = await db.query(
    'SELECT * FROM created_stories WHERE author_id=$1 AND request_key=$2',
    [user, key],
  )
  if (prior.rows[0]) return savedStory(prior.rows[0])
  const { rows } = await db.query(
    'SELECT count(*)::int AS total FROM created_stories WHERE author_id=$1',
    [user],
  )
  if (rows[0].total >= MAX_STORIES_PER_USER) throw new AppError(409, 'QUOTA_EXCEEDED')
  const added = await db.query(
    'INSERT INTO created_stories(author_id,request_key,draft) VALUES($1,$2,$3) RETURNING *',
    [user, key, draft],
  )
  return savedStory(added.rows[0])
}

async function listStories(db: PoolClient, user: string): Promise<StoryCard[]> {
  const { rows } = await db.query(
    `SELECT id,slug,finished,version,updated_at,draft->>'title' AS title,
      draft->'scenes'->0->>'backdrop' AS backdrop
     FROM created_stories WHERE author_id=$1 ORDER BY updated_at DESC`,
    [user],
  )
  return rows.map(({ updated_at, ...card }) => ({ ...card, updatedAt: updated_at.toISOString() }))
}

/** Publishing the same draft twice changes nothing. */
async function publish(db: PoolClient, user: string, id: string): Promise<SavedStory> {
  const { rows } = await db.query(
    `SELECT s.*, v.story IS NOT DISTINCT FROM s.draft AS unchanged FROM created_stories s
     LEFT JOIN created_story_versions v ON v.slug=s.slug AND v.version=s.version
     WHERE s.id=$1 AND s.author_id=$2 FOR UPDATE OF s`,
    [id, user],
  )
  const row = rows[0]
  if (!row) throw new AppError(404, 'NOT_FOUND')
  const saved = savedStory(row)
  if (row.unchanged) return saved
  if (!saved.finished || findStoryProblems(saved.draft).length > 0) {
    throw new AppError(422, 'BAD_REQUEST')
  }
  const version = (saved.version ?? 0) + 1
  await db.query(
    'INSERT INTO created_story_versions(story_id,author_id,slug,version,story) VALUES($1,$2,$3,$4,$5)',
    [id, user, saved.slug, version, saved.draft],
  )
  await db.query('DELETE FROM created_story_versions WHERE slug=$1 AND version<=$2', [
    saved.slug,
    version - VERSIONS_KEPT,
  ])
  await db.query('UPDATE created_stories SET version=$2 WHERE id=$1', [id, version])
  return { ...saved, version }
}

/** The newest version, or the exact one a player started with. */
export async function findPublishedStory(pool: Pool, slug: string, version?: number) {
  const { rows } = await pool.query(
    `SELECT story,version FROM created_story_versions
     WHERE slug=$1 AND ($2::int IS NULL OR version=$2) ORDER BY version DESC LIMIT 1`,
    [slug, version ?? null],
  )
  if (!rows[0]) return null
  return { story: CreatedStory.parse(rows[0].story), version: rows[0].version as number }
}

const findDraft = (pool: Pool, user: string, slug: string) =>
  withUserScope(pool, user, async (db) => {
    const { rows } = await db.query(
      'SELECT draft FROM created_stories WHERE slug=$1 AND author_id=$2',
      [slug, user],
    )
    return rows[0] ? CreatedStory.parse(rows[0].draft) : null
  })

const markFinished = (pool: Pool, user: string, slug: string) =>
  withUserScope(pool, user, (db) =>
    db.query('UPDATE created_stories SET finished=true WHERE slug=$1 AND author_id=$2', [
      slug,
      user,
    ]),
  )

/** Finds the story a solo player means. Drafts are only for the person who writes them. */
export function createdStorySource(
  pool: Pool,
  getUserId: (req: Request) => Promise<string | null>,
) {
  return {
    async find(req: Request, slug: string, version?: number) {
      if (!z.uuid().safeParse(slug).success) return null
      if (version !== DRAFT_VERSION) return findPublishedStory(pool, slug, version)
      const user = await getUserId(req)
      const story = user && (await findDraft(pool, user, slug))
      if (!story || findStoryProblems(story).length > 0) return null
      return { story, version }
    },
    async finishDraft(req: Request, slug: string) {
      const user = await getUserId(req)
      if (user) await markFinished(pool, user, slug)
    },
  }
}
export type CreatedStorySource = ReturnType<typeof createdStorySource>

function toPoster(slug: string, story: CreatedStory): StoryPoster {
  const { locale, title, tagline, cast, scenes, endings } = story
  return {
    slug,
    locale,
    title,
    tagline,
    backdrop: scenes[0]?.backdrop as string,
    cast: cast.map(({ id, name, portrait, about }) => ({ id, name, portrait, about })),
    endings: endings.length,
  }
}

type Deps = Pick<AccountRouteDeps, 'pool' | 'getAuthUserId'> & { createEnabled: boolean }

export function registerCreatedStoryRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  { pool, getAuthUserId, createEnabled }: Deps,
): void {
  async function asCreator<T>(c: Context, run: (db: PoolClient, user: string) => Promise<T>) {
    const user = await getAuthUserId?.(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')
    return withUserScope(pool, user, (db) => run(db, user))
  }
  const found = <T>(row: T | undefined): T => {
    if (!row) throw new AppError(404, 'NOT_FOUND')
    return row
  }
  const limitBody = bodyLimit({
    maxSize: MAX_STORY_BYTES,
    onError: () => {
      throw new AppError(413, 'BAD_REQUEST')
    },
  })

  app.get('/api/my-stories', async (c) => c.json(await asCreator(c, listStories)))
  app.post('/api/my-stories', limitBody, async (c) => {
    if (!createEnabled) throw new AppError(403, 'FORBIDDEN')
    const key = uuid(c.req.header('X-Idempotency-Key'))
    const draft = await readStory(c)
    return c.json(await asCreator(c, (db, user) => addStory(db, user, key, draft)), 201)
  })
  app.get('/api/my-stories/:id', async (c) => {
    const id = uuid(c.req.param('id'))
    const saved = await asCreator(c, async (db, user) => {
      const { rows } = await db.query(
        'SELECT * FROM created_stories WHERE id=$1 AND author_id=$2',
        [id, user],
      )
      return savedStory(found(rows[0]))
    })
    return c.json(saved)
  })
  app.put('/api/my-stories/:id', limitBody, async (c) => {
    const id = uuid(c.req.param('id'))
    const draft = await readStory(c)
    const saved = await asCreator(c, async (db, user) => {
      const { rows } = await db.query(
        'UPDATE created_stories SET draft=$3,updated_at=now() WHERE id=$1 AND author_id=$2 RETURNING *',
        [id, user, draft],
      )
      return savedStory(found(rows[0]))
    })
    return c.json(saved)
  })
  app.delete('/api/my-stories/:id', async (c) => {
    const id = uuid(c.req.param('id'))
    await asCreator(c, async (db, user) => {
      const { rows } = await db.query(
        'DELETE FROM created_stories WHERE id=$1 AND author_id=$2 RETURNING id',
        [id, user],
      )
      found(rows[0])
    })
    return c.body(null, 204)
  })
  app.post('/api/my-stories/:id/publish', async (c) => {
    if (!createEnabled) throw new AppError(403, 'FORBIDDEN')
    const id = uuid(c.req.param('id'))
    return c.json(await asCreator(c, (db, user) => publish(db, user, id)))
  })
  app.get('/api/shared-stories/:slug', async (c) => {
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')
    const slug = z.uuid().safeParse(c.req.param('slug'))
    const published = slug.success ? await findPublishedStory(pool, slug.data) : null
    if (!slug.success || !published) throw new AppError(404, 'NOT_FOUND')
    return c.json(toPoster(slug.data, published.story))
  })
}
