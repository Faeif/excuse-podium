import type { Redis } from 'ioredis'

export type MinimalRedis = Pick<Redis, 'get' | 'set' | 'del' | 'incr' | 'expire'>

const DEFAULT_COMMAND_TIMEOUT_MS = 800
const PENDING_SENTINEL = '__EP_IDEM_PENDING__'

/** Runs a Redis promise with a strict command timeout so slow Redis never stalls Node's event loop. */
async function withRedisTimeout<T>(
  promise: Promise<T>,
  timeoutMs = DEFAULT_COMMAND_TIMEOUT_MS,
): Promise<{ ok: true; value: T } | { ok: false }> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const value = await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('redis_cmd_timeout')), timeoutMs)
      }),
    ])
    return { ok: true, value }
  } catch {
    return { ok: false }
  } finally {
    if (timer) clearTimeout(timer)
  }
}

/**
 * Strict Bounded LRU Map with TTL for L1 container memory safety (prevents unbounded RAM leaks).
 */
export class BoundedLruCache<T> {
  private readonly store = new Map<string, { value: T; expiresAt: number }>()
  readonly maxEntries: number

  constructor(maxEntries = 1000) {
    this.maxEntries = Math.max(16, maxEntries)
  }

  get(key: string, now = Date.now()): T | undefined {
    const hit = this.store.get(key)
    if (!hit) return undefined
    if (hit.expiresAt <= now) {
      this.store.delete(key)
      return undefined
    }
    // Refresh recency (O(1) Map re-insertion)
    this.store.delete(key)
    this.store.set(key, hit)
    return hit.value
  }

  set(key: string, value: T, ttlMs: number, now = Date.now()): void {
    if (this.store.has(key)) this.store.delete(key)
    this.store.set(key, { value, expiresAt: now + ttlMs })
    while (this.store.size > this.maxEntries) {
      const oldestKey = this.store.keys().next().value
      if (oldestKey === undefined) break
      this.store.delete(oldestKey)
    }
  }

  delete(key: string): void {
    this.store.delete(key)
  }

  get size(): number {
    return this.store.size
  }
}

export type IdempotencyAcquireResult<T> =
  { state: 'acquired' } | { state: 'pending' } | { state: 'hit'; payload: T }

export interface DistributedIdempotencyStore {
  acquire<T>(key: string, pendingTtlSec?: number): Promise<IdempotencyAcquireResult<T>>
  complete<T>(key: string, payload: T, resultTtlSec?: number): Promise<void>
  release(key: string): Promise<void>
}

const MAX_IDEM_VALUE_BYTES = 16_384

/**
 * 2-Phase Distributed Idempotency Store (L2 Redis with Bounded L1 fallback):
 * - Phase 1: `SET NX EX 30` claims exclusive execution across ALL Cloud Run instances,
 *   preventing concurrent 50ms double-taps from double-charging coins or saving duplicate messages.
 * - Phase 2: Stores compact JSON result with mandatory TTL (default 120s) and hard 16KB value cap.
 * - Never exceeds `maxLocalEntries` in container RAM even if Redis is offline.
 */
export function createDistributedIdempotencyStore(
  redis?: MinimalRedis | undefined,
  opts?: { maxLocalEntries?: number; commandTimeoutMs?: number },
): DistributedIdempotencyStore {
  const local = new BoundedLruCache<string>(opts?.maxLocalEntries ?? 1000)
  const timeoutMs = opts?.commandTimeoutMs ?? DEFAULT_COMMAND_TIMEOUT_MS
  const fullKey = (k: string) => `ep:idem:${k}`

  return {
    async acquire<T>(key: string, pendingTtlSec = 35): Promise<IdempotencyAcquireResult<T>> {
      const rKey = fullKey(key)
      if (redis) {
        const claimed = await withRedisTimeout(
          redis.set(rKey, PENDING_SENTINEL, 'EX', pendingTtlSec, 'NX'),
          timeoutMs,
        )
        if (claimed.ok) {
          if (claimed.value === 'OK') return { state: 'acquired' }
          const existing = await withRedisTimeout(redis.get(rKey), timeoutMs)
          if (existing.ok && existing.value) {
            if (existing.value === PENDING_SENTINEL) return { state: 'pending' }
            try {
              return { state: 'hit', payload: JSON.parse(existing.value) as T }
            } catch {
              return { state: 'acquired' }
            }
          }
          return { state: 'pending' }
        }
      }

      const cached = local.get(rKey)
      if (cached === PENDING_SENTINEL) return { state: 'pending' }
      if (cached) {
        try {
          return { state: 'hit', payload: JSON.parse(cached) as T }
        } catch {
          local.delete(rKey)
        }
      }
      local.set(rKey, PENDING_SENTINEL, pendingTtlSec * 1000)
      return { state: 'acquired' }
    },

    async complete<T>(key: string, payload: T, resultTtlSec = 120): Promise<void> {
      const rKey = fullKey(key)
      const serialized = JSON.stringify(payload)
      if (Buffer.byteLength(serialized, 'utf8') > MAX_IDEM_VALUE_BYTES) {
        // Guard Redis memory: release lock rather than storing giant payload blobs.
        await this.release(key)
        return
      }
      local.set(rKey, serialized, resultTtlSec * 1000)
      if (redis) {
        await withRedisTimeout(redis.set(rKey, serialized, 'EX', resultTtlSec), timeoutMs)
      }
    },

    async release(key: string): Promise<void> {
      const rKey = fullKey(key)
      local.delete(rKey)
      if (redis) {
        await withRedisTimeout(redis.del(rKey), timeoutMs)
      }
    },
  }
}

export interface SharedAiHealthStore {
  recordSuccess(model: string): Promise<void>
  recordFailure(model: string): Promise<void>
  rankModels(models: readonly string[]): Promise<string[]>
}

const FAILURE_THRESHOLD = 3
const HEALTH_TTL_SEC = 60

/**
 * Shared Multi-Instance AI Model Health Tracker (L2 Redis + L1 Bounded LRU):
 * - When any model hits >=3 consecutive 5xx/timeouts across ANY Cloud Run container,
 *   automatically demotes it behind healthy fallbacks in 0ms for 60 seconds.
 */
export function createSharedAiHealthStore(
  redis?: MinimalRedis | undefined,
  opts?: { commandTimeoutMs?: number },
): SharedAiHealthStore {
  const localFails = new BoundedLruCache<number>(200)
  const timeoutMs = opts?.commandTimeoutMs ?? DEFAULT_COMMAND_TIMEOUT_MS
  const hKey = (model: string) => `ep:ai:fail:${model}`

  return {
    async recordSuccess(model: string): Promise<void> {
      localFails.delete(model)
      if (redis) {
        await withRedisTimeout(redis.del(hKey(model)), timeoutMs)
      }
    },

    async recordFailure(model: string): Promise<void> {
      const nextLocal = (localFails.get(model) ?? 0) + 1
      localFails.set(model, nextLocal, HEALTH_TTL_SEC * 1000)
      if (redis) {
        const res = await withRedisTimeout(redis.incr(hKey(model)), timeoutMs)
        if (res.ok && res.value === 1) {
          await withRedisTimeout(redis.expire(hKey(model), HEALTH_TTL_SEC), timeoutMs)
        }
      }
    },

    async rankModels(models: readonly string[]): Promise<string[]> {
      if (models.length <= 1) return [...models]
      const healthy: string[] = []
      const degraded: string[] = []
      for (const m of models) {
        let fails = localFails.get(m) ?? 0
        if (redis) {
          const res = await withRedisTimeout(redis.get(hKey(m)), timeoutMs)
          if (res.ok) {
            if (!res.value) {
              localFails.delete(m)
              fails = 0
            } else {
              const parsed = Number(res.value)
              fails = Number.isFinite(parsed) ? parsed : 0
            }
          }
        }
        if (fails >= FAILURE_THRESHOLD) degraded.push(m)
        else healthy.push(m)
      }
      return [...healthy, ...degraded]
    },
  }
}

/**
 * Single-Flight Coalescer preventing Cache Stampede / Thundering Herd when hot keys expire.
 */
export function createSingleFlightCache<T>(ttlMs: number, maxEntries = 256) {
  const cache = new BoundedLruCache<T>(maxEntries)
  const inFlight = new Map<string, Promise<T>>()

  return {
    async getOrLoad(key: string, loader: () => Promise<T>): Promise<T> {
      const hit = cache.get(key)
      if (hit !== undefined) return hit
      const running = inFlight.get(key)
      if (running) return running
      const promise = loader()
        .then((val) => {
          cache.set(key, val, ttlMs)
          return val
        })
        .finally(() => {
          inFlight.delete(key)
        })
      inFlight.set(key, promise)
      return promise
    },
    invalidate(key: string) {
      cache.delete(key)
    },
  }
}
