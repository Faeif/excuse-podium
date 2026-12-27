import { randomUUID } from 'node:crypto'
import { CustomCardsResponse, MAX_CUSTOM_CARDS_PER_ROOM } from '@ep/contracts'
import { Redis } from 'ioredis'
import { afterAll, describe, expect, test } from 'vitest'
import { RedisRoomStore, roomCustomCardsKey } from '../../src/adapters/pubsub.ts'
import { createLogger } from '../../src/lib/logger.ts'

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

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const randomCode = () =>
  Array.from({ length: 4 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join('')

const usedCodes: string[] = []

afterAll(async () => {
  if (reachable && usedCodes.length > 0) {
    await redis.del(...usedCodes.map(roomCustomCardsKey))
  }
  redis.disconnect()
})

describe.skipIf(!reachable)('Redis atomic custom sabotage card moderation', () => {
  test('enforces MAX_CUSTOM_CARDS_PER_ROOM atomically under concurrent submissions with TTL', async () => {
    const code = randomCode()
    usedCodes.push(code)
    const store = new RedisRoomStore(redis, createLogger())

    const attempts = Array.from({ length: MAX_CUSTOM_CARDS_PER_ROOM + 8 }, (_, idx) =>
      store.addCustomCard(code, {
        id: randomUUID(),
        kind: idx % 2 === 0 ? 'must' : 'banned',
        word: `คำทดสอบ${idx + 1}`,
        authorPlayerId: `p-${idx}`,
        authorName: `Player${idx}`,
        status: 'pending',
        createdAt: Date.now() + idx,
      }),
    )

    const results = await Promise.all(attempts)
    expect(results.filter((r) => r.status === 'ok')).toHaveLength(MAX_CUSTOM_CARDS_PER_ROOM)
    expect(results.filter((r) => r.status === 'quota_exceeded')).toHaveLength(8)

    const listed = await store.listCustomCards(code)
    expect(listed).toHaveLength(MAX_CUSTOM_CARDS_PER_ROOM)
    expect(() => CustomCardsResponse.parse({ cards: listed })).not.toThrow()
    expect(await redis.ttl(roomCustomCardsKey(code))).toBeGreaterThan(60 * 60)
  })

  test('deduplicates identical words and atomically moderates pending -> approved/rejected', async () => {
    const code = randomCode()
    usedCodes.push(code)
    const store = new RedisRoomStore(redis, createLogger())

    const first = await store.addCustomCard(code, {
      id: 'card-1',
      kind: 'must',
      word: 'ชานมไข่มุก',
      authorPlayerId: 'p-1',
      authorName: 'Palm',
      status: 'pending',
      createdAt: 1000,
    })
    expect(first.status).toBe('ok')

    const dup = await store.addCustomCard(code, {
      id: 'card-2',
      kind: 'must',
      word: 'ชานมไข่มุก',
      authorPlayerId: 'p-2',
      authorName: 'Mind',
      status: 'pending',
      createdAt: 1001,
    })
    expect(dup.status).toBe('duplicate')
    if (dup.status === 'duplicate') {
      expect(dup.card.id).toBe('card-1')
    }
    expect(await store.hasApprovedCustomCard(code, 'must', 'ชานมไข่มุก')).toBe(false)

    const approved = await store.moderateCustomCard(code, 'card-1', 'approved')
    expect(approved?.status).toBe('approved')
    expect(await store.hasApprovedCustomCard(code, 'must', 'ชานมไข่มุก')).toBe(true)

    const rejected = await store.moderateCustomCard(code, 'card-1', 'rejected')
    expect(rejected?.status).toBe('rejected')
    expect(await store.hasApprovedCustomCard(code, 'must', 'ชานมไข่มุก')).toBe(false)
    expect(await store.moderateCustomCard(code, 'missing-id', 'approved')).toBeNull()
  })
})
