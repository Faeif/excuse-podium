import { describe, expect, it, vi } from 'vitest'
import {
  BoundedLruCache,
  createDistributedIdempotencyStore,
  createSharedAiHealthStore,
  createSingleFlightCache,
  type MinimalRedis,
} from './redisGuard.ts'

function createFakeRedis(): MinimalRedis {
  const kv = new Map<string, string>()
  return {
    get: vi.fn(async (k: string) => kv.get(k) ?? null),
    set: vi.fn(async (k: string, v: string, ...args: unknown[]) => {
      const hasNx = args.includes('NX')
      if (hasNx && kv.has(k)) return null
      kv.set(k, v)
      return 'OK'
    }) as unknown as MinimalRedis['set'],
    del: vi.fn(async (k: string) => (kv.delete(k) ? 1 : 0)) as unknown as MinimalRedis['del'],
    incr: vi.fn(async (k: string) => {
      const next = (Number(kv.get(k) ?? '0') || 0) + 1
      kv.set(k, String(next))
      return next
    }),
    expire: vi.fn(async () => 1),
  }
}

describe('Staff SWE Redis & Container RAM Guardrails', () => {
  it('BoundedLruCache strictly enforces maxEntries cap so container RAM never leaks', () => {
    const lru = new BoundedLruCache<number>(20)
    for (let i = 0; i < 150; i++) {
      lru.set(`k-${i}`, i, 60_000)
    }
    expect(lru.size).toBe(20)
    expect(lru.get('k-0')).toBeUndefined()
    expect(lru.get('k-149')).toBe(149)
  })

  it('2-Phase Distributed Idempotency prevents 50ms concurrent double-tap race across containers', async () => {
    const redis = createFakeRedis()
    const instanceA = createDistributedIdempotencyStore(redis)
    const instanceB = createDistributedIdempotencyStore(redis)

    const first = await instanceA.acquire<{ ok: boolean }>('u1:s1:req-99')
    expect(first).toEqual({ state: 'acquired' })

    // 50ms later, retry hits a DIFFERENT Cloud Run container while instanceA is still calling LLM!
    const concurrentRetry = await instanceB.acquire<{ ok: boolean }>('u1:s1:req-99')
    expect(concurrentRetry).toEqual({ state: 'pending' })

    // instanceA finishes and writes compact result to Redis
    await instanceA.complete('u1:s1:req-99', { ok: true })

    // Subsequent retry on instanceB receives the cached result without re-billing coins
    const replay = await instanceB.acquire<{ ok: boolean }>('u1:s1:req-99')
    expect(replay).toEqual({ state: 'hit', payload: { ok: true } })
  })

  it('Redis timeout gracefully falls back without stalling the Node event loop', async () => {
    const slowRedis: MinimalRedis = {
      get: () => new Promise(() => {}),
      set: (() => new Promise(() => {})) as unknown as MinimalRedis['set'],
      del: (() => new Promise(() => {})) as unknown as MinimalRedis['del'],
      incr: () => new Promise(() => {}),
      expire: () => new Promise(() => {}),
    }
    const store = createDistributedIdempotencyStore(slowRedis, { commandTimeoutMs: 40 })
    const started = Date.now()
    const res = await store.acquire('u1:s1:slow-test')
    expect(res).toEqual({ state: 'acquired' })
    expect(Date.now() - started).toBeLessThan(250)
  })

  it('Shared AI Health Store demotes failing primary model across all instances after 3 failures', async () => {
    const redis = createFakeRedis()
    const instanceA = createSharedAiHealthStore(redis)
    const instanceB = createSharedAiHealthStore(redis)

    const models = ['model/primary', 'model/fallback']
    expect(await instanceB.rankModels(models)).toEqual(['model/primary', 'model/fallback'])

    await instanceA.recordFailure('model/primary')
    await instanceA.recordFailure('model/primary')
    await instanceA.recordFailure('model/primary')

    // Instance B sees degraded primary immediately in 0ms!
    expect(await instanceB.rankModels(models)).toEqual(['model/fallback', 'model/primary'])

    // Recovery restores primary order
    await instanceB.recordSuccess('model/primary')
    expect(await instanceA.rankModels(models)).toEqual(['model/primary', 'model/fallback'])
  })

  it('Single-Flight Cache coalesces 20 concurrent cache misses into 1 loader call (anti-stampede)', async () => {
    const sf = createSingleFlightCache<string>(5_000)
    let calls = 0
    const loader = async () => {
      calls += 1
      await new Promise((r) => setTimeout(r, 20))
      return 'hot-catalog-payload'
    }
    const results = await Promise.all(
      Array.from({ length: 20 }, () => sf.getOrLoad('catalog:th', loader)),
    )
    expect(calls).toBe(1)
    expect(results.every((r) => r === 'hot-catalog-payload')).toBe(true)
  })
})
