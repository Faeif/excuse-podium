import { createHash } from 'node:crypto'
import type { Redis } from 'ioredis'
import { SlidingWindowLimiter } from '../domain/voice.ts'
import type { Logger } from '../lib/logger.ts'

export const MIC_STARTS_PER_DAY = 2000
export const SPOKEN_LINES_PER_DAY = 6000

const DAY_MS = 24 * 60 * 60_000
const KEPT_SECONDS = 2 * 24 * 60 * 60

export type DailyCapName = 'mic' | 'voice'
export type DailyCapLimits = Record<DailyCapName, number>
export type DailyCaps = {
  allow: (name: DailyCapName) => Promise<boolean>
}

export const DAILY_CAP_LIMITS: DailyCapLimits = {
  mic: MIC_STARTS_PER_DAY,
  voice: SPOKEN_LINES_PER_DAY,
}

const utcDay = () => new Date().toISOString().slice(0, 10)

/** ±10% jitter avoids synchronized expirations while staying comfortably past the UTC day. */
const ttlWithJitter = () => Math.round(KEPT_SECONDS * (0.9 + Math.random() * 0.2))

const DAILY_CAP_LUA = `
local n = redis.call('INCR', KEYS[1])
if n == 1 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[2]))
end
if n <= tonumber(ARGV[1]) then
  return 1
end
return 0
`

const DAILY_CAP_SHA = createHash('sha1').update(DAILY_CAP_LUA).digest('hex')

export function localDailyCaps(limits: DailyCapLimits = DAILY_CAP_LIMITS): DailyCaps {
  const limiters: Record<DailyCapName, SlidingWindowLimiter> = {
    mic: new SlidingWindowLimiter(limits.mic, DAY_MS),
    voice: new SlidingWindowLimiter(limits.voice, DAY_MS),
  }
  return {
    allow: async (name) => limiters[name].allow('all'),
  }
}

export type RedisDailyCapsOptions = {
  day?: () => string
  logger?: Pick<Logger, 'warn'>
}

/** Counts daily mic and voice usage in Redis across every API instance (1-RTT atomic Lua). */
export function redisDailyCaps(
  redis: Pick<Redis, 'eval' | 'evalsha'>,
  limits: DailyCapLimits = DAILY_CAP_LIMITS,
  { day = utcDay, logger }: RedisDailyCapsOptions = {},
): DailyCaps {
  const fallback = localDailyCaps(limits)

  return {
    allow: async (name) => {
      const limit = limits[name]
      if (limit <= 0) return false
      const key = `ep:cap:${name}:${day()}`
      const ttl = String(ttlWithJitter())
      const max = String(limit)
      try {
        const res = await redis.evalsha(DAILY_CAP_SHA, 1, key, max, ttl)
        return Number(res) === 1
      } catch (error) {
        if (error instanceof Error && error.message.includes('NOSCRIPT')) {
          try {
            const res = await redis.eval(DAILY_CAP_LUA, 1, key, max, ttl)
            return Number(res) === 1
          } catch (retryError) {
            const reason = retryError instanceof Error ? retryError.message : 'unknown'
            logger?.warn({ cap: name, reason }, 'daily_cap_redis_failed')
            return fallback.allow(name)
          }
        }
        const reason = error instanceof Error ? error.message : 'unknown'
        logger?.warn({ cap: name, reason }, 'daily_cap_redis_failed')
        return fallback.allow(name)
      }
    },
  }
}
