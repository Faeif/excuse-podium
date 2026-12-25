import { randomUUID } from 'node:crypto'
import { Pool } from 'pg'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import {
  allowAppCoins,
  readAppCoins,
  returnAppCoins,
  takeAppCoins,
} from '../../src/adapters/appCoins.ts'
import { withUserScope } from '../../src/adapters/postgres.ts'
import { runMigrations } from '../../src/db/migrate.ts'
import { createOrderBook } from '../../src/domain/appOrders.ts'
import { NotMadeError, type Offer } from '../../src/domain/making.ts'
import { AppError } from '../../src/lib/errors.ts'

const url = process.env.TEST_DATABASE_URL
const isLocal = url && ['localhost', '127.0.0.1'].includes(new URL(url).hostname)
if (!isLocal && process.env.REQUIRE_POSTGRES === '1') throw new Error('Postgres is required')

const PRICE = 20
const made = { usd: 0.03, result: { id: 'x' } }

describe.skipIf(!isLocal)('what connected apps have made', () => {
  const pool = new Pool({ connectionString: url, max: 5 })
  beforeAll(async () => void (await runMigrations(pool)))
  afterAll(() => pool.end())

  async function customer(perDay: number | null, make: Offer['make'] = async () => made) {
    const user = randomUUID()
    const asUser = <T>(run: Parameters<typeof withUserScope<T>>[2]) =>
      withUserScope(pool, user, run)
    if (perDay !== null) await asUser((db) => allowAppCoins(db, user, perDay))
    const offer: Offer = {
      spentOn: 'picture',
      coins: PRICE,
      make,
      tell: async () => ({ answer: 'drawn' }),
    }
    return {
      user,
      settings: 'https://example.com/settings',
      maker: { priceOf: () => PRICE, offer: async () => offer },
      coins: {
        read: () => asUser((db) => readAppCoins(db, user)),
        take: (coins: number) => asUser((db) => takeAppCoins(db, user, coins)),
        giveBack: (coins: number) => asUser((db) => returnAppCoins(db, user, coins)),
      },
    }
  }
  function book(waitMs?: number, refuse?: Error) {
    const sold: number[] = []
    const hold = async ({ coins }: { coins: number }) => {
      if (refuse) throw refuse
      return async ({ result }: typeof made) => {
        if ('id' in result) sold.push(coins)
        return result
      }
    }
    return { sold, ...createOrderBook(hold as never, waitMs) }
  }

  test('nothing is spent until the person says that apps may spend', async () => {
    const { place, sold } = book()
    const someone = await customer(null)
    const answer = await place(someone, 'draw_picture', {})
    expect(answer).toMatchObject({ isError: true })
    expect(answer.text).toContain(someone.settings)
    expect(sold).toEqual([])
  })

  test('stops at what is allowed for a day, also when asked at the same time', async () => {
    const someone = await customer(50)
    const taken = await Promise.all([1, 2, 3, 4].map(() => someone.coins.take(PRICE)))
    expect(taken.filter(Boolean)).toHaveLength(2)
    expect(await someone.coins.read()).toEqual({ perDay: 50, used: 40 })
    const { place, sold } = book()
    expect((await place(someone, 'draw_picture', {})).text).toContain('10 of the 50')
    expect(sold).toEqual([])
  })

  test('what did not turn out does not count', async () => {
    const refusals: [Offer['make'], Error?][] = [
      [async () => ({ usd: 0, result: { error: 'CONTENT_REFUSED' } })],
      [() => Promise.reject(new NotMadeError('lost'))],
      [async () => made, new AppError(402, 'QUOTA_EXCEEDED')],
    ]
    for (const [make, refuse] of refusals) {
      const someone = await customer(50, make)
      const { place, sold } = book(undefined, refuse)
      expect((await place(someone, 'draw_picture', {})).isError).toBe(true)
      expect(await someone.coins.read()).toEqual({ perDay: 50, used: 0 })
      expect(sold).toEqual([])
    }
  })

  test('what takes long is asked for again, by nobody else, and paid once', async () => {
    let finish = () => {}
    const someone = await customer(50, () => new Promise((done) => (finish = () => done(made))))
    const { place, check, sold } = book(300)
    const waiting = await place(someone, 'film_clip', {})
    const order = /"(.+)"/.exec(waiting.text)?.[1] ?? ''
    expect(waiting).toMatchObject({ isError: false })
    expect((await place(someone, 'film_clip', {})).text).toContain(order)
    expect((await check('somebody-else', order)).isError).toBe(true)
    finish()
    expect((await check(someone.user, order)).text).toContain('drawn')
    expect((await check(someone.user, order)).isError).toBe(false)
    expect(sold).toEqual([PRICE])
  })
})
