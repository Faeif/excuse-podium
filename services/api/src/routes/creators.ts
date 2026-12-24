import { CreatorProfile, Locale } from '@ep/contracts'
import { loadCommunityRules } from '@ep/scenarios'
import type { Context, Hono } from 'hono'
import type { Pool } from 'pg'
import { z } from 'zod'
import {
  accountOf,
  popularStories,
  rankCreators,
  readCreator,
  readOwnCreator,
  readStanding,
  saveCreator,
  setFollowing,
  setHeart,
} from '../adapters/creators.ts'
import { listedStories } from '../adapters/storyListings.ts'
import type { WalletStore } from '../domain/billing.ts'
import { checkSafeText } from '../domain/textSafety.ts'
import { AppError } from '../lib/errors.ts'
import { isAdult } from './age.ts'

/** The same for everyone, and nobody minds a minute. */
const FOR_A_MINUTE = 'public, max-age=60'

interface Deps {
  pool: Pool
  getUserId: (req: Request) => Promise<string | null>
  walletStore?: WalletStore | undefined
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
  { pool, getUserId, walletStore }: Deps,
): void {
  const rules = loadCommunityRules()
  const gift = walletStore ? rules.gift.price : null
  const signedIn = async (c: Context) => {
    const user = await getUserId(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    return user
  }

  app.get('/api/creator', async (c) => c.json(await readOwnCreator(pool, await signedIn(c))))
  app.put('/api/creator', async (c) => {
    const user = await signedIn(c)
    const given = CreatorProfile.safeParse(await c.req.json().catch(() => null))
    if (!given.success) throw new AppError(400, 'BAD_REQUEST')
    const { name, greeting } = given.data
    if (checkSafeText(`${name} ${greeting}`)) throw new AppError(422, 'CONTENT_REFUSED')
    return c.json(await saveCreator(pool, user, given.data))
  })

  app.get('/api/creators', async (c) => {
    c.header('Cache-Control', FOR_A_MINUTE)
    return c.json(await rankCreators(pool, localeOf(c), rules))
  })
  app.get('/api/creators/:id', async (c) => {
    const creator = uuidOf(c, 'id')
    const user = await getUserId(c.req.raw)
    const page = await readCreator(pool, creator, user)
    const withAdult = await isAdult(pool, user)
    const wanted = { locale: localeOf(c), after: null, withAdult, sort: 'new', creator } as const
    const { stories } = await listedStories(pool, wanted, rules.ranking)
    return c.json({ ...page, gift, stories })
  })
  app.on(['PUT', 'DELETE'], '/api/creators/:id/follow', async (c) => {
    await setFollowing(pool, uuidOf(c, 'id'), await signedIn(c), c.req.method === 'PUT')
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
    const standing = await readStanding(pool, uuidOf(c, 'slug'), await getUserId(c.req.raw))
    return c.json({ ...standing, gift })
  })
  app.on(['PUT', 'DELETE'], '/api/shared-stories/:slug/heart', async (c) => {
    await setHeart(pool, uuidOf(c, 'slug'), await signedIn(c), c.req.method === 'PUT')
    return c.body(null, 204)
  })
  app.get('/api/popular-stories', async (c) => {
    c.header('Cache-Control', FOR_A_MINUTE)
    return c.json(await popularStories(pool, rules.popular))
  })
}
