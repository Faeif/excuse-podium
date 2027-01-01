import { randomUUID } from 'node:crypto'
import { requireMcpAuth } from '@better-auth/mcp'
import {
  AppCoinsChoice,
  CONNECTOR_SCOPES,
  type Connections,
  CreatedStory,
  type PlanLimits,
} from '@ep/contracts'
import { loadSkills, loadStoryChatRules } from '@ep/scenarios'
import { type AuthInfo, createMcpHandler } from '@modelcontextprotocol/server'
import type { Hono } from 'hono'
import type { Pool, PoolClient } from 'pg'
import { z } from 'zod'
import english from '../../../../packages/i18n/messages/en/studio.json' with { type: 'json' }
import thai from '../../../../packages/i18n/messages/th/studio.json' with { type: 'json' }
import { allowAppCoins, readAppCoins, returnAppCoins, takeAppCoins } from '../adapters/appCoins.ts'
import {
  countEdit,
  type Deed,
  disconnectApp,
  editsThisMonth,
  isStillConnected,
  listApps,
  noteDeed,
} from '../adapters/connections.ts'
import {
  InMemoryRateLimiterStore,
  type RateLimiterStore,
  rateLimitHeaders,
} from '../adapters/distributedLimits.ts'
import { withUserScope } from '../adapters/postgres.ts'
import type { OrderBook, OrderResultStore } from '../domain/appOrders.ts'
import {
  type AppWorkshop,
  connectorServer,
  NoEditsLeftError,
  NoRoomLeftError,
  type StoryDesk,
} from '../domain/connectorTools.ts'
import { makerFor, type Workshop } from '../domain/making.ts'
import { listOwnThings } from '../domain/ownPictures.ts'
import { shelfWith } from '../domain/pictureLibrary.ts'
import { clearStoryTranslationCache } from '../domain/translationMemory.ts'
import { type AuthInstance, connectorUrl } from '../lib/auth.ts'
import type { ApiEnv } from '../lib/env.ts'
import { AppError } from '../lib/errors.ts'
import type { Logger } from '../lib/logger.ts'
import { addStory, changeStory, listStories } from './createdStories.ts'

const MAX_BODY_BYTES = 3_000_000
const CALLS_PER_MINUTE = 120
const MINUTE_MS = 60_000

export interface ConnectorRouteDeps {
  env: ApiEnv
  auth: AuthInstance
  pool: Pool
  limitsOf: Limits
  /** Nothing when nothing can be drawn or filmed here. */
  making?: { workshop: Workshop; orders: OrderBook } | undefined
  orderResultStore?: OrderResultStore | undefined
  getAuthUserId: (req: Request) => Promise<string | null>
  rateLimiter?: RateLimiterStore | undefined
  logger?: Pick<Logger, 'error'>
}

type Limits = (user: string) => Promise<PlanLimits>

/**
 * Per-story_id in-process write queue executed BEFORE acquiring a pg.Pool connection.
 * Prevents parallel MCP tool bursts on the same story from starving pg.Pool(max=5) on FOR UPDATE locks.
 */
const storyWriteQueues = new Map<string, Promise<unknown>>()

function enqueueStoryWrite<T>(storyId: string, run: () => Promise<T>): Promise<T> {
  const prev = storyWriteQueues.get(storyId) ?? Promise.resolve()
  const next = prev.catch(() => undefined).then(run)
  const settled = next
    .catch(() => undefined)
    .finally(() => {
      if (storyWriteQueues.get(storyId) === settled) storyWriteQueues.delete(storyId)
    })
  storyWriteQueues.set(storyId, settled)
  return next
}

function storyDesk(pool: Pool, user: string, origin: string, limitsOf: Limits): StoryDesk {
  const asUser = <T>(run: (db: PoolClient) => Promise<T>) => withUserScope(pool, user, run)
  // In one transaction with the change itself: a change that fails is not counted.
  const count = async (db: PoolClient, limit: number | null) => {
    if (!(await countEdit(db, user, limit))) throw new NoEditsLeftError()
  }
  return {
    list: () => asUser((db) => listStories(db, user)),
    open: (id) =>
      asUser(async (db) => {
        const { rows } = await db.query(
          'SELECT draft FROM created_stories WHERE id=$1 AND author_id=$2',
          [id, user],
        )
        return rows[0] ? CreatedStory.parse(rows[0].draft) : null
      }),
    slugOf: (id) =>
      asUser(async (db) => {
        const { rows } = await db.query(
          'SELECT slug FROM created_stories WHERE id=$1 AND author_id=$2',
          [id, user],
        )
        return rows[0]?.slug ?? null
      }),
    add: async (story) => {
      const { connectorEdits, stories } = await limitsOf(user)
      return asUser(async (db) => {
        await count(db, connectorEdits)
        return (await addStory(db, user, randomUUID(), story, stories)).id
      }).catch((error) => {
        if (error instanceof AppError && error.code === 'QUOTA_EXCEEDED')
          throw new NoRoomLeftError()
        throw error
      })
    },
    change: (id, change) =>
      enqueueStoryWrite(`${user}:${id}`, async () => {
        const { connectorEdits } = await limitsOf(user)
        return asUser(async (db) => {
          const result = await changeStory(db, user, id, change)
          if (result?.ok) await count(db, connectorEdits)
          return result
        })
      }),
    shelf: async () => shelfWith(await asUser((db) => listOwnThings(db, user))),
    linkTo: (id) => `${origin}/create/${id}`,
    saveTranslation: ({ storyId, targetLocale, title, tagline, payload, status }) =>
      asUser(async (db) => {
        const owned = await db.query<{ id: string }>(
          'SELECT id FROM created_stories WHERE id = $1 AND author_id = $2',
          [storyId, user],
        )
        if (!owned.rows[0]) return { ok: false as const, why: 'story not found' }
        await db.query(
          `INSERT INTO story_translations (story_id, version, locale, author_id, title, tagline, payload, source, status)
           VALUES ($1, 1, $2, $3, $4, $5, $6::jsonb, 'creator', $7)
           ON CONFLICT (story_id, version, locale) DO UPDATE SET
             title = EXCLUDED.title,
             tagline = EXCLUDED.tagline,
             payload = EXCLUDED.payload,
             status = EXCLUDED.status,
             updated_at = now()`,
          [storyId, targetLocale, user, title, tagline, JSON.stringify(payload), status],
        )
        clearStoryTranslationCache(storyId)
        return { ok: true as const, locale: targetLocale, status }
      }),
  }
}

function appWorkshop(
  { workshop, orders }: { workshop: Workshop; orders: OrderBook },
  pool: Pool,
  user: string,
  origin: string,
): AppWorkshop {
  const asUser = <T>(run: (db: PoolClient) => Promise<T>) => withUserScope(pool, user, run)
  const listOwn = () => asUser((db) => listOwnThings(db, user))
  const customer = {
    user,
    maker: makerFor({ ...workshop, user, listOwn }),
    coins: {
      read: () => asUser((db) => readAppCoins(db, user)),
      take: (coins: number) => asUser((db) => takeAppCoins(db, user, coins)),
      giveBack: (coins: number) => asUser((db) => returnAppCoins(db, user, coins)),
    },
    settings: `${origin}/settings?tab=agents`,
  }
  return {
    ...workshop,
    place: (name, input, model) => orders.place(customer, name, input, model),
    check: (order) => orders.check(user, order),
  }
}

const ToolCall = z.object({
  method: z.literal('tools/call'),
  params: z.object({
    name: z.string(),
    arguments: z.object({ story_id: z.uuid().nullable().catch(null) }).catch({ story_id: null }),
  }),
})
const DEEDS: Record<string, Deed['did']> = {
  list_stories: 'reading',
  open_story: 'reading',
  find_pictures: 'reading',
  read_skill: 'reading',
  play_test: 'testing',
  new_story: 'starting',
  next_part: 'starting',
  draw_picture: 'making',
  draw_face: 'making',
  film_clip: 'making',
  check_order: 'making',
}

/** What an app asks for, in the few words its person is told about it. */
async function deedIn(request: Request): Promise<Deed | null> {
  const call = ToolCall.safeParse(await request.json().catch(() => null))
  if (!call.success) return null
  const { name, arguments: input } = call.data.params
  return { did: DEEDS[name] ?? 'writing', story: input.story_id }
}

const refusal = (status: number, error: string, headers: Record<string, string> = {}) =>
  Response.json(
    { jsonrpc: '2.0', error: { code: -32000, message: error }, id: null },
    { status, headers },
  )

export function registerConnectorRoutes(
  app: Hono<{ Variables: { requestId: string } }>,
  {
    env,
    auth,
    pool,
    limitsOf,
    making,
    orderResultStore,
    getAuthUserId,
    rateLimiter: providedLimiter,
    logger,
  }: ConnectorRouteDeps,
): void {
  const skills = loadSkills()
  const { connector: instructions } = loadStoryChatRules()
  const blank = { th: thai.blank, en: english.blank }
  const rateLimiter = providedLimiter ?? new InMemoryRateLimiterStore()
  const url = connectorUrl(env)
  const signInAgain = `Bearer error="invalid_token", resource_metadata="${env.BETTER_AUTH_URL}/.well-known/oauth-protected-resource/api/mcp"`

  const handler = createMcpHandler(
    ({ authInfo }) => {
      const user = String(authInfo?.extra?.user)
      return connectorServer({
        desk: storyDesk(pool, user, env.APP_ORIGIN, limitsOf),
        workshop: making && appWorkshop(making, pool, user, env.APP_ORIGIN),
        idempotencyStore: orderResultStore,
        idempotencyUser: user,
        canEdit: authInfo?.scopes.includes('stories:write') ?? false,
        instructions,
        skills,
        blank,
      })
    },
    {
      maxRequestBodySize: MAX_BODY_BYTES,
      onerror: (err) => logger?.error({ err }, 'connector_failed'),
    },
  )

  const answer = requireMcpAuth(
    auth,
    async (request, { sub, azp, scope }) => {
      const [user, clientId] = [String(sub), String(azp)]
      if (!(await isStillConnected(pool, user, clientId)))
        return refusal(401, 'disconnected', { 'WWW-Authenticate': signInAgain })
      const verdict = await rateLimiter.consume('mcp-connector', user, CALLS_PER_MINUTE, MINUTE_MS)
      if (!verdict.allowed) return refusal(429, 'too many calls', rateLimitHeaders(verdict))
      const authInfo: AuthInfo = {
        token: '',
        clientId,
        scopes: String(scope).split(' '),
        extra: { user },
      }
      const copy = request.clone()
      const [response] = await Promise.all([
        handler.fetch(request, { authInfo }),
        deedIn(copy)
          .then((deed) => deed && noteDeed(pool, { user, clientId, ...deed }))
          .catch((err: unknown) => logger?.error({ err }, 'connector_deed_not_noted')),
      ])
      return response
    },
    { resource: url, requiredScopes: ['stories:read'], challengeScopes: CONNECTOR_SCOPES },
  )

  app.all('/api/mcp', (c) => answer(c.req.raw))
  app.get('/.well-known/*', (c) => auth.handler(c.req.raw))

  const signedIn = async (request: Request) => {
    const user = await getAuthUserId(request)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    return user
  }
  app.get('/api/connections', async (c) => {
    const user = await signedIn(c.req.raw)
    const [apps, coins, used, { connectorEdits: limit }] = await Promise.all([
      listApps(pool, user),
      withUserScope(pool, user, (db) => readAppCoins(db, user)),
      withUserScope(pool, user, (db) => editsThisMonth(db, user)),
      limitsOf(user),
    ])
    return c.json({ url, apps, edits: { used, limit }, coins } satisfies Connections)
  })
  app.put('/api/connections/coins', async (c) => {
    const user = await signedIn(c.req.raw)
    const choice = AppCoinsChoice.safeParse(await c.req.json().catch(() => null))
    if (!choice.success) throw new AppError(400, 'BAD_REQUEST')
    await withUserScope(pool, user, (db) => allowAppCoins(db, user, choice.data.perDay))
    return c.body(null, 204)
  })
  app.delete('/api/connections/:id', async (c) => {
    const user = await signedIn(c.req.raw)
    if (!(await disconnectApp(pool, user, c.req.param('id')))) throw new AppError(404, 'NOT_FOUND')
    return c.body(null, 204)
  })
}
