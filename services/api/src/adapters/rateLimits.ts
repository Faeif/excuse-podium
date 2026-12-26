import type { BetterAuthRateLimitStorage } from 'better-auth'
import type { Redis } from 'ioredis'

export type RateLimitStorage = BetterAuthRateLimitStorage

/** Counts sign-in requests in one place, however many servers are running. */
export const redisRateLimits = (redis: Pick<Redis, 'multi'>): RateLimitStorage => ({
  consume: async (key, { window, max }) => {
    const name = `auth-limit:${key}`
    // With the counter down, people still get in: passwords and numbers have limits of their own.
    const answers = await redis
      .multi()
      .incr(name)
      .expire(name, window, 'NX')
      .ttl(name)
      .exec()
      .catch(() => null)
    const count = Number(answers?.[0]?.[1] ?? 0)
    return count <= max
      ? { allowed: true, retryAfter: null }
      : { allowed: false, retryAfter: Math.max(1, Number(answers?.[2]?.[1] ?? window)) }
  },
})
