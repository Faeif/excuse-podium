import { createHash } from 'node:crypto'
import type { SpendLimits } from '@ep/scenarios'
import type { Redis } from 'ioredis'
import type { Logger } from '../lib/logger.ts'

const KEPT_SECONDS = 2 * 24 * 60 * 60
const MICRO = 1_000_000

export class DailySpendReachedError extends Error {
  override name = 'DailySpendReachedError'
}

const utcDay = () => new Date().toISOString().slice(0, 10)

/** Atomic 1-RTT spend gate: increments only when the call fits inside the daily cap. */
const SPEND_CHECK_LUA = `
local cur = tonumber(redis.call('GET', KEYS[1]) or '0')
local price = tonumber(ARGV[1])
local cap = tonumber(ARGV[2])
if cur + price > cap then
  return 0
end
local nextVal = redis.call('INCRBY', KEYS[1], price)
if nextVal == price then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[3]))
end
return 1
`

const SPEND_CHECK_SHA = createHash('sha1').update(SPEND_CHECK_LUA).digest('hex')

/** Counts every paid call before it is made, on one tally shared with the game worker. A price is
 * for a whole host, or for one path of a host that also answers free questions. */
export function capDailySpend(
  redis: Pick<Redis, 'eval' | 'evalsha'>,
  { dailyUsd, usdPerCall }: SpendLimits,
  fetchFn: typeof fetch = fetch,
  day: () => string = utcDay,
  logger?: Pick<Logger, 'warn'>,
  maxInstances = 4,
): typeof fetch {
  const localSpendByDay = new Map<string, number>()

  // Divide fallback cap across configured Cloud Run max-instances so a Redis outage never multiplies spend.
  const fallbackInstances = Math.max(1, Math.floor(maxInstances))
  const consumeLocal = (dayKey: string, price: number, cap: number): boolean => {
    const localCap = Math.max(price, Math.floor(cap / fallbackInstances))
    const cur = localSpendByDay.get(dayKey) ?? 0
    if (cur + price > localCap) return false
    if (localSpendByDay.size > 8) localSpendByDay.clear()
    localSpendByDay.set(dayKey, cur + price)
    return true
  }

  return async (input, init) => {
    const { hostname, pathname } = new URL(input instanceof Request ? input.url : input)
    const usd = usdPerCall[hostname] ?? usdPerCall[hostname + pathname]
    if (usd) {
      const today = day()
      const key = `ep:spend:${today}`
      const price = Math.round(usd * MICRO)
      const cap = Math.round(dailyUsd * MICRO)
      let allowed: boolean
      try {
        const res = await redis.evalsha(
          SPEND_CHECK_SHA,
          1,
          key,
          String(price),
          String(cap),
          String(KEPT_SECONDS),
        )
        allowed = Number(res) === 1
      } catch (err) {
        if (err instanceof Error && err.message.includes('NOSCRIPT')) {
          try {
            const res = await redis.eval(
              SPEND_CHECK_LUA,
              1,
              key,
              String(price),
              String(cap),
              String(KEPT_SECONDS),
            )
            allowed = Number(res) === 1
          } catch (retryErr) {
            logger?.warn(
              { reason: retryErr instanceof Error ? retryErr.message : 'unknown' },
              'daily_spend_redis_failed',
            )
            allowed = consumeLocal(today, price, cap)
          }
        } else {
          logger?.warn(
            { reason: err instanceof Error ? err.message : 'unknown' },
            'daily_spend_redis_failed',
          )
          allowed = consumeLocal(today, price, cap)
        }
      }
      if (!allowed) throw new DailySpendReachedError()
    }
    return fetchFn(input, init)
  }
}
