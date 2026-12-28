import { randomUUID } from 'node:crypto'
import { CustomEpisode, Locale, SharedEpisode, Slug } from '@ep/contracts'
import { catalogRoomEpisode } from '@ep/scenarios'
import type { Hono } from 'hono'
import type { Pool, PoolClient } from 'pg'
import { z } from 'zod'
import { withUserScope } from '../adapters/postgres.ts'
import { checkSafeText } from '../domain/textSafety.ts'
import type { Bulkhead } from '../lib/bulkhead.ts'
import { AppError } from '../lib/errors.ts'
import type { AccountRouteDeps } from './account.ts'
import { findPartyStory } from './createdStories.ts'

export const MAX_EPISODES_PER_USER = 50

function uuid(input: unknown) {
  const parsed = z.uuid().safeParse(input)
  if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
  return parsed.data
}

function record(row: Record<string, unknown>) {
  const episode = CustomEpisode.parse(row.episode)
  return {
    id: uuid(row.id),
    episode,
    remixCount:
      episode.unlisted || episode.remixPolicy === 'off' ? null : z.int().parse(row.remix_count),
  }
}

async function body(req: Request) {
  const raw = await req.json().catch(() => null)
  const data = CustomEpisode.safeParse(raw)
  if (!data.success) throw new AppError(400, 'BAD_REQUEST')
  const { text, hiddenLore } = data.data
  if (checkSafeText(JSON.stringify([text, hiddenLore]))) throw new AppError(422, 'BAD_REQUEST')
  return data.data
}

async function assertRoomForOneMore(db: PoolClient, user: string, key: string) {
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,1))', [user])
  const { rows } = await db.query(
    'SELECT count(*)::int AS total FROM episodes WHERE author_id=$1 AND request_key<>$2',
    [user, key],
  )
  if (rows[0].total >= MAX_EPISODES_PER_USER) throw new AppError(409, 'QUOTA_EXCEEDED')
}

export async function findPublishedEpisode(
  pool: Pool,
  slug: string,
): Promise<CustomEpisode | null> {
  const { rows } = await pool.query(
    "SELECT episode FROM episodes WHERE episode->>'shareSlug'=$1 AND episode->>'status'='published'",
    [slug],
  )
  return CustomEpisode.safeParse(rows[0]?.episode).data ?? null
}

async function save(
  db: PoolClient,
  user: string,
  key: string,
  episode: CustomEpisode,
  source?: { id: string; root: string },
) {
  await assertRoomForOneMore(db, user, key)
  const result = await db.query(
    `INSERT INTO episodes(author_id,request_key,episode,remix_policy,forked_from_id,root_episode_id)
 VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING *`,
    [user, key, episode, episode.remixPolicy, source?.id, source?.root],
  )
  if (result.rows[0]) return record(result.rows[0])
  const prior = await db.query('SELECT * FROM episodes WHERE author_id=$1 AND request_key=$2', [
    user,
    key,
  ])
  if (!prior.rows[0] || prior.rows[0].forked_from_id !== (source?.id ?? null))
    throw new AppError(409, 'BAD_REQUEST')
  return record(prior.rows[0])
}

async function remix(db: PoolClient, user: string, id: string, key: string) {
  const { rows } = await db.query(
    "SELECT * FROM episodes WHERE id=$1 AND episode->>'status'='published'",
    [id],
  )
  if (!rows[0]) throw new AppError(403, 'FORBIDDEN')
  const original = CustomEpisode.parse(rows[0].episode)
  if (original.remixPolicy === 'off' || (original.unlisted && rows[0].author_id !== user))
    throw new AppError(403, 'FORBIDDEN')
  if (original.remixPolicy === 'template') {
    delete original.secrets
    delete original.hiddenLore
    delete original.secretEndings
  }
  const clone = await save(
    db,
    user,
    key,
    { ...original, status: 'draft', shareSlug: randomUUID() },
    { id, root: rows[0].root_episode_id ?? id },
  )
  if (rows[0].author_id !== user) {
    await db.query(
      'INSERT INTO episode_remixers(source_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING',
      [id, user],
    )
  }
  return clone
}

async function library(db: PoolClient, user: string, before: string | undefined) {
  const episodes = await db.query(
    'SELECT * FROM episodes WHERE author_id=$1 AND ($2::uuid IS NULL OR id<$2) ORDER BY id DESC LIMIT 50',
    [user, before === undefined ? null : uuid(before)],
  )
  const history = await db.query(
    'SELECT id,stage_id,winner_name,winner_score,created_at FROM matches WHERE host_user_id=$1 ORDER BY created_at DESC,id DESC LIMIT 50',
    [user],
  )
  const endings = await db.query(
    'SELECT stage_id,ending_key,unlocked_at FROM ending_unlocks WHERE user_id=$1 ORDER BY unlocked_at DESC',
    [user],
  )
  return { episodes: episodes.rows.map(record), history: history.rows, endings: endings.rows }
}

function authenticated(deps: AccountRouteDeps) {
  return async function scoped<T>(
    req: Request,
    fn: (db: PoolClient, user: string) => Promise<T>,
    id?: string,
  ) {
    const user = await deps.getAuthUserId?.(req)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!deps.pool) throw new AppError(503, 'INTERNAL_ERROR')
    return withUserScope(deps.pool, user, async (db) => {
      // Serialize policy changes with cloning without requiring write access to the source.
      if (id) await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [uuid(id)])
      return fn(db, user)
    }).catch((error: unknown) => {
      if (error instanceof Error && 'code' in error && error.code === '23505')
        throw new AppError(409, 'BAD_REQUEST')
      throw error
    })
  }
}
type Scope = ReturnType<typeof authenticated>
function mutations<E extends { Variables: { requestId: string } }>(app: Hono<E>, scoped: Scope) {
  app.put('/api/episodes/:id', async (c) =>
    c.json(
      await scoped(
        c.req.raw,
        async (db, user) => {
          const episode = await body(c.req.raw)
          const { rows } = await db.query(
            'UPDATE episodes SET episode=$3,remix_policy=$4 WHERE id=$1 AND author_id=$2 RETURNING *',
            [c.req.param('id'), user, episode, episode.remixPolicy],
          )
          if (!rows[0]) throw new AppError(403, 'FORBIDDEN')
          return record(rows[0])
        },
        c.req.param('id'),
      ),
    ),
  )
  app.delete('/api/episodes/:id', async (c) => {
    await scoped(
      c.req.raw,
      async (db, user) => {
        const deleted = await db.query('DELETE FROM episodes WHERE id=$1 AND author_id=$2', [
          c.req.param('id'),
          user,
        ])
        if (!deleted.rowCount) throw new AppError(403, 'FORBIDDEN')
      },
      c.req.param('id'),
    )
    return c.body(null, 204)
  })
}
export function registerEpisodeRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  deps: AccountRouteDeps & { createEnabled?: boolean; publicReadBulkhead?: Bulkhead | undefined },
) {
  const scoped = authenticated(deps)
  const runPublic = <T>(fn: () => Promise<T>) =>
    deps.publicReadBulkhead ? deps.publicReadBulkhead.run(fn) : fn()
  mutations(app, scoped)
  app.get('/api/episodes', async (c) =>
    c.json(await scoped(c.req.raw, (db, user) => library(db, user, c.req.query('before')))),
  )
  app.post('/api/episodes', async (c) => {
    if (deps.createEnabled === false) throw new AppError(403, 'FORBIDDEN')
    return c.json(
      await scoped(c.req.raw, async (db, user) =>
        save(db, user, uuid(c.req.header('X-Idempotency-Key')), await body(c.req.raw)),
      ),
      201,
    )
  })
  app.post('/api/episodes/:id/remix', async (c) =>
    c.json(
      await scoped(
        c.req.raw,
        (db, user) => remix(db, user, c.req.param('id'), uuid(c.req.header('X-Idempotency-Key'))),
        c.req.param('id'),
      ),
      201,
    ),
  )
  app.get('/api/shared-episodes/:slug', async (c) => {
    const slug = Slug.safeParse(c.req.param('slug'))
    if (!slug.success) throw new AppError(404, 'NOT_FOUND')
    const story = catalogRoomEpisode(slug.data, Locale.catch('th').parse(c.req.query('locale')))
    if (story) return c.json(story.episode)
    const { pool } = deps
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')
    return c.json(
      await runPublic(async () => {
        const made = await findPartyStory(pool, slug.data)
        if (made) return made.episode
        const shared = SharedEpisode.safeParse(await findPublishedEpisode(pool, slug.data))
        if (!shared.success) throw new AppError(404, 'NOT_FOUND')
        return shared.data
      }),
    )
  })
  app.get('/api/episodes/:id', async (c) =>
    c.json(
      await scoped(c.req.raw, async (db, user) => {
        const { rows } = await db.query('SELECT * FROM episodes WHERE id=$1 AND author_id=$2', [
          uuid(c.req.param('id')),
          user,
        ])
        if (!rows[0]) throw new AppError(403, 'FORBIDDEN')
        return record(rows[0])
      }),
    ),
  )
}
