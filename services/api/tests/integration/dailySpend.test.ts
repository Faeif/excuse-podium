import { randomUUID } from 'node:crypto'
import { Redis } from 'ioredis'
import { afterAll, describe, expect, test, vi } from 'vitest'
import { capDailySpend, DailySpendReachedError } from '../../src/adapters/dailySpend.ts'

const redis = new Redis(process.env.REDIS_URL ?? 'redis://127.0.0.1:6379', {
  maxRetriesPerRequest: 1,
  retryStrategy: () => null,
})
redis.on('error', () => undefined)
const reachable = await redis.ping().then(
  () => true,
  () => false,
)
if (!reachable && process.env.REQUIRE_REDIS === '1') throw new Error('Redis is required')

const day = `test-${randomUUID()}`
const limits = {
  dailyUsd: 0.005,
  usdPerCall: { 'paid.example': 0.002, 'mixed.example/key': 0.002 },
}

afterAll(async () => {
  if (reachable) await redis.del(`ep:spend:${day}`)
  redis.disconnect()
})

describe.skipIf(!reachable)('the daily limit on paid calls', () => {
  test('lets calls through until the day is spent, and never blocks the free ones', async () => {
    const provider = vi.fn<typeof fetch>(async () => new Response('ok'))
    const call = capDailySpend(redis, limits, provider, () => day)

    await call('https://paid.example/speak')
    await call(new Request('https://paid.example/think'))
    await expect(call('https://paid.example/speak')).rejects.toThrow(DailySpendReachedError)
    expect(provider).toHaveBeenCalledTimes(2)

    await call('https://free.example/file')
    await call('https://mixed.example/list')
    expect(provider).toHaveBeenCalledTimes(4)
    await expect(call('https://mixed.example/key')).rejects.toThrow(DailySpendReachedError)
    expect(await redis.ttl(`ep:spend:${day}`)).toBeGreaterThan(24 * 60 * 60)
  })
})
