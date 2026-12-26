import { randomUUID } from 'node:crypto'
import { Redis } from 'ioredis'
import { afterAll, describe, expect, test } from 'vitest'
import { redisRateLimits } from '../../src/adapters/rateLimits.ts'

const REDIS_URL = process.env.REDIS_URL

describe.skipIf(!REDIS_URL)('sign-in limits', () => {
  const one = new Redis(REDIS_URL ?? '', { lazyConnect: true })
  const other = new Redis(REDIS_URL ?? '', { lazyConnect: true })
  afterAll(() => Promise.all([one.quit(), other.quit()]))

  test('two servers count together, and say how long to wait', async () => {
    const key = randomUUID()
    const ask = (redis: Redis) => redisRateLimits(redis).consume(key, { window: 30, max: 2 })
    expect((await ask(one)).allowed).toBe(true)
    expect((await ask(other)).allowed).toBe(true)
    const third = await ask(one)
    expect(third.allowed).toBe(false)
    expect(third.retryAfter).toBeGreaterThan(20)
  })

  test('nobody is locked out because the counter is down', async () => {
    const broken = {
      multi: () => ({
        incr: () => broken.multi(),
        expire: () => broken.multi(),
        ttl: () => broken.multi(),
        exec: () => Promise.reject(new Error('down')),
      }),
    }
    const answer = await redisRateLimits(broken as never).consume('x', { window: 30, max: 2 })
    expect(answer.allowed).toBe(true)
  })
})
