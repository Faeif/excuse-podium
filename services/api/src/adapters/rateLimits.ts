import type { BetterAuthRateLimitStorage } from 'better-auth'
import type { Redis } from 'ioredis'
import { InMemoryRateLimiterStore } from './distributedLimits.ts'

export type RateLimitStorage = BetterAuthRateLimitStorage

/** Counts sign-in requests in one place across instances, with bounded local fallback if Redis drops. */
export const redisRateLimits = (redis: Pick<Redis, 'multi'>): RateLimitStorage => {
  const fallback = new InMemoryRateLimiterStore(5_000)

  return {
    consume: async (key, { window, max }) => {
      const name = `auth-limit:${key}`
      const answers = await redis
        .multi()
        .incr(name)
        .expire(name, window, 'NX')
        .ttl(name)
        .exec()
        .catch(() => null)
      if (!answers || answers.some(([err]) => err !== null && err !== undefined)) {
        const local = await fallback.consume('auth', key, max, window * 1000)
        return local.allowed
          ? { allowed: true, retryAfter: null }
          : { allowed: false, retryAfter: Math.max(1, local.retryAfterSeconds) }
      }
      const count = Number(answers[0]?.[1] ?? 0)
      const rawTtl = Number(answers[2]?.[1] ?? window)
      const retryAfter = rawTtl > 0 ? rawTtl : window
      return count <= max ? { allowed: true, retryAfter: null } : { allowed: false, retryAfter }
    },
  }
}
