import { createHmac } from 'node:crypto'
import { CatalogSeasonId, Locale, ReviewDecision, StoryReport } from '@ep/contracts'
import { loadCommunityRules } from '@ep/scenarios'
import type { Context, Hono } from 'hono'
import type { Pool, PoolClient } from 'pg'
import { z } from 'zod'
import {
  enforceLimit,
  InMemoryRateLimiterStore,
  type RateLimiterStore,
} from '../adapters/distributedLimits.ts'
import { withUserScope } from '../adapters/postgres.ts'
import {
  askForListing,
  decide,
  leaveListing,
  listedStories,
  readListing,
  reportStory,
  reviewQueue,
} from '../adapters/storyListings.ts'
import type { WebPushDispatcher } from '../adapters/webPush.ts'
import { type ClientIpOptions, extractClientIp } from '../domain/clientIp.ts'
import type { Bulkhead } from '../lib/bulkhead.ts'
import { AppError } from '../lib/errors.ts'
import { isAdult } from './age.ts'

const REPORTS_PER_HOUR = 10
const HOUR_MS = 60 * 60_000

const PageQuery = z.object({
  locale: Locale,
  after: z
    .string()
    .transform((text) => text.split('_'))
    .pipe(z.tuple([z.iso.datetime(), z.coerce.number<string>(), z.uuid()]))
    .transform(([asOf, score, slug]) => ({ asOf, score, slug }))
    .optional(),
  sort: z.enum(['hot', 'new']).default('hot'),
  genre: CatalogSeasonId.optional(),
  following: z.literal('1').optional(),
})

interface Deps {
  pool: Pool
  getUserId: (req: Request) => Promise<string | null>
  reviewers: readonly string[]
  /** Keeps the people who report unreadable in the database. */
  secret: string
  rateLimiter?: RateLimiterStore | undefined
  publicReadBulkhead?: Bulkhead | undefined
  ipOptions?: ClientIpOptions | undefined
  push?: WebPushDispatcher
}

async function parsed<T>(c: Context, shape: z.ZodType<T>): Promise<T> {
  const given = shape.safeParse(await c.req.json().catch(() => null))
  if (!given.success) throw new AppError(400, 'BAD_REQUEST')
  return given.data
}

const uuid = (input: unknown) => {
  const given = z.uuid().safeParse(input)
  if (!given.success) throw new AppError(404, 'NOT_FOUND')
  return given.data
}

/** The public page of stories people made. Nothing gets on it before a person has looked. */
export function registerStoryListingRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  {
    pool,
    getUserId,
    reviewers,
    secret,
    rateLimiter: providedLimiter,
    publicReadBulkhead,
    ipOptions,
    push,
  }: Deps,
): void {
  const { ranking } = loadCommunityRules()
  const rateLimiter = providedLimiter ?? new InMemoryRateLimiterStore()
  const runPublic = <T>(fn: () => Promise<T>) =>
    publicReadBulkhead ? publicReadBulkhead.run(fn) : fn()

  const listedCache = new Map<string, { exp: number; promise: Promise<unknown> }>()
  const cacheTtlMs = process.env.VITEST ? 0 : 15_000
  const clearListedCache = () => listedCache.clear()

  app.get('/api/listed-stories', async (c) => {
    const query = PageQuery.safeParse(c.req.query())
    if (!query.success) throw new AppError(400, 'BAD_REQUEST')
    const { after = null, following, ...rest } = query.data
    const user = await getUserId(c.req.raw)
    if (following && !user) throw new AppError(401, 'UNAUTHORIZED')
    const follower = following && user ? user : undefined
    // Micro-cache anonymous first-page non-following reads (15s) to absorb cold-start bursts cleanly.
    if (cacheTtlMs > 0 && !user && !after && !follower) {
      const key = `${rest.locale}:${rest.sort}:${rest.genre ?? 'all'}`
      const now = Date.now()
      const hit = listedCache.get(key)
      if (hit && hit.exp > now) return c.json(await hit.promise)
      const promise = runPublic(() =>
        listedStories(
          pool,
          { ...rest, after: null, withAdult: false, follower: undefined },
          ranking,
        ),
      ).catch((err) => {
        listedCache.delete(key)
        throw err
      })
      listedCache.set(key, { exp: now + cacheTtlMs, promise })
      return c.json(await promise)
    }
    return c.json(
      await runPublic(async () => {
        const withAdult = await isAdult(pool, user)
        return listedStories(pool, { ...rest, after, withAdult, follower }, ranking)
      }),
    )
  })
  registerCreatorSide(app, { pool, getUserId, reviewers, onChange: clearListedCache })
  app.post('/api/shared-stories/:slug/report', async (c) => {
    const slug = uuid(c.req.param('slug'))
    const report = await parsed(c, StoryReport)
    const ip = extractClientIp(c.req.raw, ipOptions)
    await enforceLimit(rateLimiter, 'story-report', ip, REPORTS_PER_HOUR, HOUR_MS)
    const who = (await getUserId(c.req.raw)) ?? ip
    const reporter = createHmac('sha256', secret).update(`report:${who}`).digest('hex')
    await withUserScope(pool, reporter, (db) => reportStory(db, slug, reporter, report))
    return c.body(null, 204)
  })
  registerReviewing(app, { pool, getUserId, reviewers, push, onChange: clearListedCache })
}

function registerCreatorSide<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  { pool, getUserId, reviewers, onChange }: Omit<Deps, 'secret'> & { onChange?: () => void },
): void {
  const asCreator =
    (run: (db: PoolClient, user: string, id: string) => Promise<unknown>, mutates = false) =>
    async (c: Context) => {
      // With nobody to review there is no page to ask for.
      if (reviewers.length === 0) throw new AppError(404, 'NOT_FOUND')
      const user = await getUserId(c.req.raw)
      if (!user) throw new AppError(401, 'UNAUTHORIZED')
      const id = uuid(c.req.param('id'))
      const result = await withUserScope(pool, user, (db) => run(db, user, id))
      if (mutates) onChange?.()
      return c.json(result)
    }
  app.get('/api/my-stories/:id/listing', asCreator(readListing))
  app.put('/api/my-stories/:id/listing', asCreator(askForListing, true))
  app.delete('/api/my-stories/:id/listing', asCreator(leaveListing, true))
}

function registerReviewing<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  { pool, getUserId, reviewers, push, onChange }: Omit<Deps, 'secret'> & { onChange?: () => void },
): void {
  /** Anyone else learns nothing, not even that this exists. */
  const reviewerOf = async (c: Context) => {
    const user = await getUserId(c.req.raw)
    if (!user || !reviewers.includes(user)) throw new AppError(404, 'NOT_FOUND')
    return user
  }
  app.get('/api/story-reviews', async (c) => {
    await reviewerOf(c)
    return c.json(await reviewQueue(pool))
  })
  app.post('/api/story-reviews/:slug', async (c) => {
    const reviewer = await reviewerOf(c)
    const slug = uuid(c.req.param('slug'))
    const decision = await parsed(c, ReviewDecision)
    await withUserScope(pool, reviewer, (db) => decide(db, reviewer, slug, decision))
    onChange?.()
    if (push && decision.decision !== 'keep') {
      const meta = await pool
        .query<{ id: string; author_id: string; title: string }>(
          'SELECT id, author_id, title FROM created_stories WHERE share_slug = $1 LIMIT 1',
          [slug],
        )
        .catch(() => ({ rows: [] }))
      const story = meta.rows[0]
      if (story?.author_id) {
        const approved = decision.decision === 'list'
        push.enqueue({
          userId: story.author_id,
          category: 'story_review',
          urgent: false,
          dedupeKey: `story-review:${slug}:${decision.version}:${decision.decision}`,
          topic: `rev_${slug.replace(/-/g, '').slice(0, 24)}`,
          ttlSeconds: 86_400,
          tag: `story-review-${story.id}`,
          url: approved ? `/s/${slug}` : `/create/${story.id}`,
          event: {
            kind: approved ? 'story_review_approved' : 'story_review_changes',
            storyTitle: story.title.slice(0, 64),
          },
        })
      }
    }
    return c.body(null, 204)
  })
}
