import { createHash, randomUUID } from 'node:crypto'
import type { Redis } from 'ioredis'
import { AppError } from '../lib/errors.ts'
import type { Logger } from '../lib/logger.ts'

export interface RateLimitResult {
  allowed: boolean
  limit: number
  remaining: number
  resetSeconds: number
  retryAfterSeconds: number
}

export interface RateLimiterStore {
  consume(bucket: string, key: string, limit: number, windowMs: number): Promise<RateLimitResult>
}

export interface ConcurrencyLockStore {
  acquire(scope: string, key: string, ttlMs: number): Promise<string | null>
  release(scope: string, key: string, token: string): Promise<void>
}

export function rateLimitHeaders(result: RateLimitResult): Record<string, string> {
  const headers: Record<string, string> = {
    'RateLimit-Limit': String(result.limit),
    'RateLimit-Remaining': String(result.remaining),
    'RateLimit-Reset': String(result.resetSeconds),
  }
  if (!result.allowed) {
    headers['Retry-After'] = String(Math.max(1, result.retryAfterSeconds))
  }
  return headers
}

/** Consumes 1 token from `store` and throws `429 RATE_LIMITED` with standard rate-limit headers if exceeded. */
export async function enforceLimit(
  store: RateLimiterStore,
  bucket: string,
  key: string,
  limit: number,
  windowMs: number,
): Promise<void> {
  const verdict = await store.consume(bucket, key, limit, windowMs)
  if (!verdict.allowed) {
    throw new AppError(429, 'RATE_LIMITED', undefined, rateLimitHeaders(verdict))
  }
}

/**
 * Atomic 1-RTT weighted sliding-window counter in Redis (O(1) memory per key).
 * Uses two consecutive fixed-window counters (current + previous) to approximate a true
 * sliding window without storing per-request timestamps.
 */
const SLIDING_COUNTER_LUA = `
local prevKey = KEYS[1]
local currKey = KEYS[2]
local limit = tonumber(ARGV[1])
local weightNum = tonumber(ARGV[2])
local weightDen = tonumber(ARGV[3])
local ttlMs = tonumber(ARGV[4])

local prev = tonumber(redis.call('GET', prevKey) or '0')
local curr = tonumber(redis.call('GET', currKey) or '0')
local effective = math.floor((prev * weightNum) / weightDen) + curr

if effective >= limit then
  return {0, 0}
end

local nextCurr = redis.call('INCR', currKey)
if nextCurr == 1 then
  redis.call('PEXPIRE', currKey, ttlMs)
end
local remaining = limit - (math.floor((prev * weightNum) / weightDen) + nextCurr)
if remaining < 0 then remaining = 0 end
return {1, remaining}
`

const SLIDING_COUNTER_SHA = createHash('sha1').update(SLIDING_COUNTER_LUA).digest('hex')

const RELEASE_LOCK_LUA = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
`

const RELEASE_LOCK_SHA = createHash('sha1').update(RELEASE_LOCK_LUA).digest('hex')

interface CounterEntry {
  windowId: number
  prev: number
  curr: number
  lastSeenMs: number
}

/**
 * Bounded O(1)-per-key weighted sliding-window counter in RAM.
 * Used in unit tests and as resilient fallback if Redis is temporarily unreachable.
 */
export class InMemoryRateLimiterStore implements RateLimiterStore {
  private readonly entries = new Map<string, CounterEntry>()

  constructor(
    private readonly maxKeys = 10_000,
    private readonly now: () => number = () => Date.now(),
  ) {}

  async consume(
    bucket: string,
    key: string,
    limit: number,
    windowMs: number,
  ): Promise<RateLimitResult> {
    if (limit <= 0) {
      return {
        allowed: false,
        limit: 0,
        remaining: 0,
        resetSeconds: Math.max(1, Math.ceil(windowMs / 1000)),
        retryAfterSeconds: Math.max(1, Math.ceil(windowMs / 1000)),
      }
    }
    const nowMs = this.now()
    const windowId = Math.floor(nowMs / windowMs)
    const elapsedMs = nowMs - windowId * windowMs
    const remainingMs = Math.max(1, windowMs - elapsedMs)
    const resetSeconds = Math.max(1, Math.ceil(remainingMs / 1000))
    const composite = `${bucket}:${key}`

    let entry = this.entries.get(composite)
    if (!entry) {
      this.evictIfFull(nowMs, windowMs)
      entry = { windowId, prev: 0, curr: 0, lastSeenMs: nowMs }
      this.entries.set(composite, entry)
    } else if (entry.windowId !== windowId) {
      entry.prev = entry.windowId === windowId - 1 ? entry.curr : 0
      entry.curr = 0
      entry.windowId = windowId
    }
    entry.lastSeenMs = nowMs

    const prevWeight = (windowMs - elapsedMs) / windowMs
    const effective = Math.floor(entry.prev * prevWeight) + entry.curr
    if (effective >= limit) {
      return {
        allowed: false,
        limit,
        remaining: 0,
        resetSeconds,
        retryAfterSeconds: resetSeconds,
      }
    }

    entry.curr += 1
    const remaining = Math.max(0, limit - (Math.floor(entry.prev * prevWeight) + entry.curr))
    return {
      allowed: true,
      limit,
      remaining,
      resetSeconds,
      retryAfterSeconds: 0,
    }
  }

  private evictIfFull(nowMs: number, windowMs: number): void {
    if (this.entries.size < this.maxKeys) return
    // Reclaim expired windows first before evicting an active key.
    for (const [k, v] of this.entries) {
      if (nowMs - v.lastSeenMs > windowMs * 2) {
        this.entries.delete(k)
      }
    }
    if (this.entries.size >= this.maxKeys) {
      const oldest = this.entries.keys().next().value
      if (oldest !== undefined) this.entries.delete(oldest)
    }
  }
}

export function redisRateLimiterStore(
  redis: Pick<Redis, 'eval' | 'evalsha'>,
  opts?: { logger?: Pick<Logger, 'warn'>; now?: () => number },
): RateLimiterStore {
  const now = opts?.now ?? (() => Date.now())
  const fallback = new InMemoryRateLimiterStore(10_000, now)

  return {
    async consume(bucket, key, limit, windowMs) {
      const safeWindowMs = Math.max(1_000, windowMs)
      if (limit <= 0) {
        const secs = Math.max(1, Math.ceil(safeWindowMs / 1000))
        return {
          allowed: false,
          limit: 0,
          remaining: 0,
          resetSeconds: secs,
          retryAfterSeconds: secs,
        }
      }
      const nowMs = now()
      const windowId = Math.floor(nowMs / safeWindowMs)
      const elapsedMs = nowMs - windowId * safeWindowMs
      const remainingMs = Math.max(1, safeWindowMs - elapsedMs)
      const resetSeconds = Math.max(1, Math.ceil(remainingMs / 1000))

      // Hash tag keeps prevKey and currKey in the same Redis Cluster slot (avoids CROSSSLOT).
      const hashedKey = createHash('sha256').update(key).digest('base64url').slice(0, 22)
      const prevKey = `ep:rl:{${bucket}:${hashedKey}}:${windowId - 1}`
      const currKey = `ep:rl:{${bucket}:${hashedKey}}:${windowId}`
      const ttlMs = Math.round(safeWindowMs * 2.1)

      const run = async (): Promise<[number, number]> => {
        try {
          const res = (await redis.evalsha(
            SLIDING_COUNTER_SHA,
            2,
            prevKey,
            currKey,
            String(limit),
            String(remainingMs),
            String(safeWindowMs),
            String(ttlMs),
          )) as [number, number]
          return res
        } catch (err) {
          if (err instanceof Error && err.message.includes('NOSCRIPT')) {
            return (await redis.eval(
              SLIDING_COUNTER_LUA,
              2,
              prevKey,
              currKey,
              String(limit),
              String(remainingMs),
              String(safeWindowMs),
              String(ttlMs),
            )) as [number, number]
          }
          throw err
        }
      }

      try {
        const [ok, rem] = await run()
        const allowed = Number(ok) === 1
        return {
          allowed,
          limit,
          remaining: Math.max(0, Number(rem) || 0),
          resetSeconds,
          retryAfterSeconds: allowed ? 0 : resetSeconds,
        }
      } catch (err) {
        opts?.logger?.warn(
          { bucket, reason: err instanceof Error ? err.message : 'unknown' },
          'rate_limit_redis_failed',
        )
        return fallback.consume(bucket, key, limit, windowMs)
      }
    },
  }
}

export class InMemoryConcurrencyLockStore implements ConcurrencyLockStore {
  private readonly locks = new Map<string, { token: string; expiresAt: number }>()

  async acquire(scope: string, key: string, ttlMs: number): Promise<string | null> {
    const fullKey = `${scope}:${key}`
    const now = Date.now()
    const existing = this.locks.get(fullKey)
    if (existing && existing.expiresAt > now) return null
    const token = randomUUID()
    this.locks.set(fullKey, { token, expiresAt: now + ttlMs })
    return token
  }

  async release(scope: string, key: string, token: string): Promise<void> {
    const fullKey = `${scope}:${key}`
    const existing = this.locks.get(fullKey)
    if (existing?.token === token) this.locks.delete(fullKey)
  }
}

export function redisConcurrencyLocks(
  redis: Pick<Redis, 'set' | 'eval' | 'evalsha'>,
  opts?: { logger?: Pick<Logger, 'warn'> },
): ConcurrencyLockStore {
  const fallback = new InMemoryConcurrencyLockStore()

  return {
    async acquire(scope, key, ttlMs) {
      const token = randomUUID()
      const redisKey = `ep:lock:${scope}:${key}`
      try {
        const res = await redis.set(redisKey, token, 'PX', ttlMs, 'NX')
        return res === 'OK' ? token : null
      } catch (err) {
        opts?.logger?.warn(
          { scope, reason: err instanceof Error ? err.message : 'unknown' },
          'concurrency_lock_redis_failed',
        )
        return fallback.acquire(scope, key, ttlMs)
      }
    },
    async release(scope, key, token) {
      const redisKey = `ep:lock:${scope}:${key}`
      try {
        await redis.evalsha(RELEASE_LOCK_SHA, 1, redisKey, token)
      } catch (err) {
        if (err instanceof Error && err.message.includes('NOSCRIPT')) {
          await redis.eval(RELEASE_LOCK_LUA, 1, redisKey, token).catch(() => undefined)
          return
        }
        await fallback.release(scope, key, token)
      }
    },
  }
}
