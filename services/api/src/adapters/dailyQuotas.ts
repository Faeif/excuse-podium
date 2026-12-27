import { createHash } from 'node:crypto'
import type { Redis } from 'ioredis'
import { getBangkokDateKey } from '../domain/billing.ts'
import type { Logger } from '../lib/logger.ts'

const KEPT_SECONDS = 2 * 24 * 60 * 60

export type UserDailyQuotaKind = 'host_room' | 'solo_ai'

export interface UserDailyQuotaStore {
  /** Atomically consumes 1 free daily slot if under `freeLimit`; returns true when free slot granted. */
  consumeFreeSlot(userId: string, kind: UserDailyQuotaKind, freeLimit: number): Promise<boolean>
  /** Reads current count used today (Bangkok time) for UI display. */
  usedToday(userId: string, kind: UserDailyQuotaKind): Promise<number>
}

const CONSUME_QUOTA_LUA = `
local cur = tonumber(redis.call('GET', KEYS[1]) or '0')
local limit = tonumber(ARGV[1])
if cur < limit then
  local nextVal = redis.call('INCR', KEYS[1])
  if nextVal == 1 then
    redis.call('EXPIRE', KEYS[1], tonumber(ARGV[2]))
  end
  return 1
end
return 0
`

const CONSUME_QUOTA_SHA = createHash('sha1').update(CONSUME_QUOTA_LUA).digest('hex')

const ttlWithJitter = () => Math.round(KEPT_SECONDS * (0.9 + Math.random() * 0.2))

export class InMemoryUserDailyQuotaStore implements UserDailyQuotaStore {
  private readonly counts = new Map<string, number>()

  constructor(private readonly day: () => string = () => getBangkokDateKey(new Date())) {}

  private key(userId: string, kind: UserDailyQuotaKind): string {
    return `${this.day()}:${kind}:${userId}`
  }

  async consumeFreeSlot(
    userId: string,
    kind: UserDailyQuotaKind,
    freeLimit: number,
  ): Promise<boolean> {
    if (freeLimit <= 0) return false
    const k = this.key(userId, kind)
    const cur = this.counts.get(k) ?? 0
    if (cur >= freeLimit) return false
    this.counts.set(k, cur + 1)
    return true
  }

  async usedToday(userId: string, kind: UserDailyQuotaKind): Promise<number> {
    return this.counts.get(this.key(userId, kind)) ?? 0
  }
}

export function redisUserDailyQuotas(
  redis: Pick<Redis, 'eval' | 'evalsha' | 'get'>,
  opts?: { day?: () => string; logger?: Pick<Logger, 'warn'> },
): UserDailyQuotaStore {
  const day = opts?.day ?? (() => getBangkokDateKey(new Date()))
  const fallback = new InMemoryUserDailyQuotaStore(day)
  const key = (userId: string, kind: UserDailyQuotaKind) => `ep:uquota:${day()}:${kind}:${userId}`

  return {
    async consumeFreeSlot(userId, kind, freeLimit) {
      if (freeLimit <= 0) return false
      const k = key(userId, kind)
      const max = String(freeLimit)
      const ttl = String(ttlWithJitter())
      try {
        const res = await redis.evalsha(CONSUME_QUOTA_SHA, 1, k, max, ttl)
        return Number(res) === 1
      } catch (error) {
        if (error instanceof Error && error.message.includes('NOSCRIPT')) {
          try {
            const res = await redis.eval(CONSUME_QUOTA_LUA, 1, k, max, ttl)
            return Number(res) === 1
          } catch (retryError) {
            opts?.logger?.warn(
              { kind, reason: retryError instanceof Error ? retryError.message : 'unknown' },
              'user_quota_redis_failed',
            )
            return fallback.consumeFreeSlot(userId, kind, freeLimit)
          }
        }
        opts?.logger?.warn(
          { kind, reason: error instanceof Error ? error.message : 'unknown' },
          'user_quota_redis_failed',
        )
        return fallback.consumeFreeSlot(userId, kind, freeLimit)
      }
    },
    async usedToday(userId, kind) {
      try {
        const raw = await redis.get(key(userId, kind))
        return raw ? Number(raw) || 0 : 0
      } catch {
        return fallback.usedToday(userId, kind)
      }
    },
  }
}
