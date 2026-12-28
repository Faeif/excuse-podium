import { randomUUID } from 'node:crypto'
import { Redis } from 'ioredis'
import { afterAll, describe, expect, test } from 'vitest'
import { redisAuthStorage } from '../../src/adapters/authStorage.ts'
import {
  redisConcurrencyLocks,
  redisRateLimiterStore,
} from '../../src/adapters/distributedLimits.ts'
import { redisDmQuotaStore } from '../../src/adapters/dmQuota.ts'

const redis = new Redis(process.env.REDIS_URL ?? 'redis://127.0.0.1:6379/1', {
  maxRetriesPerRequest: 1,
  retryStrategy: () => null,
})
redis.on('error', () => undefined)
const reachable = await redis.ping().then(
  () => true,
  () => false,
)
if (!reachable && process.env.REQUIRE_REDIS === '1') throw new Error('Redis is required')

const cleanupKeys: string[] = []
afterAll(async () => {
  if (reachable && cleanupKeys.length > 0) {
    await redis.del(...cleanupKeys).catch(() => undefined)
  }
  redis.disconnect()
})

describe.skipIf(!reachable)('Redis distributed rate limits, locks, and auth storage', () => {
  test('redisRateLimiterStore enforces limits atomically across two independent instances', async () => {
    const bucket = `test-${randomUUID()}`
    const key = `ip-${randomUUID()}`
    const instA = redisRateLimiterStore(redis)
    const instB = redisRateLimiterStore(redis)

    const r1 = await instA.consume(bucket, key, 2, 30_000)
    const r2 = await instB.consume(bucket, key, 2, 30_000)
    const r3 = await instA.consume(bucket, key, 2, 30_000)

    expect(r1).toMatchObject({ allowed: true, limit: 2, remaining: 1 })
    expect(r2).toMatchObject({ allowed: true, limit: 2, remaining: 0 })
    expect(r3.allowed).toBe(false)
    expect(r3.retryAfterSeconds).toBeGreaterThanOrEqual(1)
  })

  test('redisConcurrencyLocks prevents concurrent jobs across instances and checks owner on release', async () => {
    const scope = `test-${randomUUID()}`
    const user = `u-${randomUUID()}`
    cleanupKeys.push(`ep:lock:${scope}:${user}`)
    const instA = redisConcurrencyLocks(redis)
    const instB = redisConcurrencyLocks(redis)

    const tok = await instA.acquire(scope, user, 10_000)
    expect(tok).toBeTruthy()
    expect(await instB.acquire(scope, user, 10_000)).toBeNull()

    await instB.release(scope, user, 'wrong-owner')
    expect(await instB.acquire(scope, user, 10_000)).toBeNull()

    await instA.release(scope, user, tok ?? '')
    const tok2 = await instB.acquire(scope, user, 10_000)
    expect(tok2).toBeTruthy()
    await instB.release(scope, user, tok2 ?? '')
  })

  test('redisAuthStorage supports atomic getAndDelete and fixed-window increment', async () => {
    const storage = redisAuthStorage(redis)
    const k1 = `otp-${randomUUID()}`
    const k2 = `cnt-${randomUUID()}`
    cleanupKeys.push(`ep:auth:${k1}`, `ep:auth:${k2}`)

    await storage.set(k1, 'secret-token', 30)
    expect(await storage.get(k1)).toBe('secret-token')
    expect(await storage.getAndDelete(k1)).toBe('secret-token')
    expect(await storage.getAndDelete(k1)).toBeNull()

    expect(await storage.increment(k2, 30)).toBe(1)
    expect(await storage.increment(k2, 30)).toBe(2)
    expect(await redis.ttl(`ep:auth:${k2}`)).toBeGreaterThan(20)
  })

  test('redisDmQuotaStore enforces per-scene whisper and per-target turn caps across instances', async () => {
    const sceneKey = `R327:p1:s-${randomUUID()}`
    cleanupKeys.push(`ep:dmquota:${sceneKey}`)
    const instA = redisDmQuotaStore(redis, { maxWhispers: 2, maxTurnsPerWhisper: 2 })
    const instB = redisDmQuotaStore(redis, { maxWhispers: 2, maxTurnsPerWhisper: 2 })

    expect(await instA.consume(sceneKey, 'npc-1')).toEqual({
      allowed: true,
      whispersRemaining: 1,
      turnsUsedForTarget: 1,
    })
    expect(await instB.consume(sceneKey, 'npc-1')).toEqual({
      allowed: true,
      whispersRemaining: 1,
      turnsUsedForTarget: 2,
    })
    // 3rd turn on npc-1 blocked by maxTurnsPerWhisper=2
    expect(await instA.consume(sceneKey, 'npc-1')).toEqual({
      allowed: false,
      whispersRemaining: 1,
      turnsUsedForTarget: 2,
    })
    // 2nd distinct target allowed
    expect(await instB.consume(sceneKey, 'npc-2')).toEqual({
      allowed: true,
      whispersRemaining: 0,
      turnsUsedForTarget: 1,
    })
    // 3rd distinct target blocked by maxWhispers=2
    expect(await instA.consume(sceneKey, 'npc-3')).toEqual({
      allowed: false,
      whispersRemaining: 0,
      turnsUsedForTarget: 0,
    })
  })
})
