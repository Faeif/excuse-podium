import type { SpendLimits } from '@ep/scenarios'
import type { Redis } from 'ioredis'

const KEPT_SECONDS = 2 * 24 * 60 * 60
const MICRO = 1_000_000

export class DailySpendReachedError extends Error {
  override name = 'DailySpendReachedError'
}

const utcDay = () => new Date().toISOString().slice(0, 10)

/** Counts every paid call before it is made, on one tally shared with the game worker. */
export function capDailySpend(
  redis: Redis,
  { dailyUsd, usdPerCall }: SpendLimits,
  fetchFn: typeof fetch = fetch,
  day: () => string = utcDay,
): typeof fetch {
  return async (input, init) => {
    const { hostname } = new URL(input instanceof Request ? input.url : input)
    const usd = usdPerCall[hostname]
    if (usd) {
      const key = `ep:spend:${day()}`
      const spent = await redis.incrby(key, Math.round(usd * MICRO))
      await redis.expire(key, KEPT_SECONDS)
      if (spent > dailyUsd * MICRO) throw new DailySpendReachedError()
    }
    return fetchFn(input, init)
  }
}
