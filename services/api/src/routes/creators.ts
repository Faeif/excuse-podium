import { CreatorProfile, HandleCheckResponse, Locale } from '@ep/contracts'
import { loadCommunityRules, loadPenNames } from '@ep/scenarios'
import type { Context, Hono } from 'hono'
import type { Pool } from 'pg'
import { z } from 'zod'
import {
  accountOf,
  checkHandleAvailability,
  ensureOwnCreator,
  findCreatorIdByHandle,
  popularStories,
  rankCreators,
  readCreator,
  readOwnCreator,
  readStanding,
  saveCreator,
  setFollowing,
  setHeart,
} from '../adapters/creators.ts'
import {
  followedPenNames,
  penNameOf,
  rankPenNames,
  readCatalogStanding,
  readPenName,
  setCatalogHeart,
  setPenNameFollowing,
} from '../adapters/penNames.ts'
import { listedStories } from '../adapters/storyListings.ts'
import type { WalletStore } from '../domain/billing.ts'
import { checkSafeText } from '../domain/textSafety.ts'
import type { Bulkhead } from '../lib/bulkhead.ts'
import { AppError } from '../lib/errors.ts'
import { isAdult } from './age.ts'

/** The same for everyone, and nobody minds a minute. */
const FOR_A_MINUTE = 'public, max-age=60'

interface Deps {
  pool: Pool
  getUserId: (req: Request) => Promise<string | null>
  walletStore?: WalletStore | undefined
  publicReadBulkhead?: Bulkhead | undefined
}

const uuidOf = (c: Context, name: string) => {
  const given = z.uuid().safeParse(c.req.param(name))
  if (!given.success) throw new AppError(404, 'NOT_FOUND')
  return given.data
}

const localeOf = (c: Context) => {
  const given = Locale.safeParse(c.req.query('locale'))
  if (!given.success) throw new AppError(400, 'BAD_REQUEST')
  return given.data
}

/** The people behind the stories, and what others think of their work. */
export function registerCreatorRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  { pool, getUserId, walletStore, publicReadBulkhead }: Deps,
): void {
  const rules = loadCommunityRules()
  const penNames = loadPenNames()
  const gift = walletStore ? rules.gift.price : null
  const runPublic = <T>(fn: () => Promise<T>) =>
    publicReadBulkhead ? publicReadBulkhead.run(fn) : fn()
  const signedIn = async (c: Context) => {
    const user = await getUserId(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    return user
  }

  const microCache = new Map<string, { exp: number; promise: Promise<unknown> }>()
  const cacheEnabled = !process.env.VITEST
  const cachedPublic = <T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> => {
    if (!cacheEnabled || ttlMs <= 0) return runPublic(loader)
    const now = Date.now()
    const hit = microCache.get(key)
    if (hit && hit.exp > now) return hit.promise as Promise<T>
    const promise = runPublic(loader).catch((err) => {
      microCache.delete(key)
      throw err
    })
    microCache.set(key, { exp: now + ttlMs, promise })
    return promise
  }

  app.get('/api/creator', async (c) => {
    const user = await signedIn(c)
    const ensure = c.req.query('ensure') === '1'
    return c.json(ensure ? await ensureOwnCreator(pool, user) : await readOwnCreator(pool, user))
  })
  app.get('/api/creator/handle-check', async (c) => {
    const raw = c.req.query('handle') ?? ''
    const user = await getUserId(c.req.raw)
    const result = await checkHandleAvailability(pool, raw, user)
    return c.json(HandleCheckResponse.parse(result))
  })
  app.get('/api/creators/by-handle/:handle', async (c) => {
    const handle = c.req.param('handle')
    const user = await getUserId(c.req.raw)
    const locale = localeOf(c)
    const creatorId = await runPublic(() => findCreatorIdByHandle(pool, handle))
    if (!creatorId) throw new AppError(404, 'NOT_FOUND')
    return c.json(
      await runPublic(async () => {
        const page = await readCreator(pool, creatorId, user)
        const withAdult = await isAdult(pool, user)
        const wanted = { locale, after: null, withAdult, sort: 'new', creator: creatorId } as const
        const { stories } = await listedStories(pool, wanted, rules.ranking)
        return { ...page, gift, stories }
      }),
    )
  })
  app.put('/api/creator', async (c) => {
    const user = await signedIn(c)
    const given = CreatorProfile.safeParse(await c.req.json().catch(() => null))
    if (!given.success) throw new AppError(400, 'BAD_REQUEST')
    const { name, greeting, about } = given.data
    if (checkSafeText(`${name} ${greeting} ${about}`)) throw new AppError(422, 'CONTENT_REFUSED')
    return c.json(await saveCreator(pool, user, given.data))
  })

  app.get('/api/creators', async (c) => {
    const locale = localeOf(c)
    const combined = await cachedPublic(`creators:${locale}`, 15_000, async () => {
      const players = await rankCreators(pool, locale, rules)
      const ours = await rankPenNames(pool, penNames, locale)
      return [...players, ...ours].slice(0, rules.creatorsShown)
    })
    c.header('Cache-Control', FOR_A_MINUTE)
    return c.json(combined)
  })
  app.get('/api/creators/:id', async (c) => {
    const creator = uuidOf(c, 'id')
    const user = await getUserId(c.req.raw)
    const locale = localeOf(c)
    const pen = penNames.find(({ id }) => id === creator)
    if (pen) {
      const page = await runPublic(() => readPenName(pool, pen, locale, user))
      return c.json({ ...page, gift: null, stories: [] })
    }
    return c.json(
      await runPublic(async () => {
        const page = await readCreator(pool, creator, user)
        const withAdult = await isAdult(pool, user)
        const wanted = { locale, after: null, withAdult, sort: 'new', creator } as const
        const { stories } = await listedStories(pool, wanted, rules.ranking)
        return { ...page, gift, stories }
      }),
    )
  })
  app.on(['PUT', 'DELETE'], '/api/creators/:id/follow', async (c) => {
    const creator = uuidOf(c, 'id')
    const follow = penNames.some(({ id }) => id === creator) ? setPenNameFollowing : setFollowing
    await follow(pool, creator, await signedIn(c), c.req.method === 'PUT')
    return c.body(null, 204)
  })
  app.post('/api/creators/:id/gift', async (c) => {
    if (!walletStore) throw new AppError(404, 'NOT_FOUND')
    const from = await signedIn(c)
    const id = uuidOf(c, 'id')
    const key = z.uuid().safeParse(c.req.header('X-Idempotency-Key'))
    const to = await accountOf(pool, id)
    if (!key.success || to === from) throw new AppError(400, 'BAD_REQUEST')
    const { price, toCreator: arrives } = rules.gift
    const given = await walletStore.giveCoins({
      from,
      to,
      key: key.data,
      price,
      arrives,
      refId: id,
    })
    if (!given) throw new AppError(409, 'QUOTA_EXCEEDED')
    return c.json(given)
  })

  app.get('/api/shared-stories/:slug/standing', async (c) => {
    const slug = uuidOf(c, 'slug')
    const user = await getUserId(c.req.raw)
    const standing = await runPublic(() => readStanding(pool, slug, user))
    return c.json({ ...standing, gift })
  })
  app.on(['PUT', 'DELETE'], '/api/shared-stories/:slug/heart', async (c) => {
    await setHeart(pool, uuidOf(c, 'slug'), await signedIn(c), c.req.method === 'PUT')
    return c.body(null, 204)
  })
  app.get('/api/followed-pen-names', async (c) =>
    c.json(await followedPenNames(pool, await signedIn(c))),
  )
  app.get('/api/catalog/:id/standing', async (c) => {
    const story = c.req.param('id')
    const pen = penNameOf(penNames, story)
    const user = await getUserId(c.req.raw)
    const locale = localeOf(c)
    return c.json(await runPublic(() => readCatalogStanding(pool, pen, story, locale, user)))
  })
  app.on(['PUT', 'DELETE'], '/api/catalog/:id/heart', async (c) => {
    const story = c.req.param('id') as string
    penNameOf(penNames, story)
    await setCatalogHeart(pool, story, await signedIn(c), c.req.method === 'PUT')
    return c.body(null, 204)
  })
  app.get('/api/popular-stories', async (c) => {
    c.header('Cache-Control', FOR_A_MINUTE)
    return c.json(
      await cachedPublic('popular-stories', 15_000, () => popularStories(pool, rules.popular)),
    )
  })
}
