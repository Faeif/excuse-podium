import { randomUUID } from 'node:crypto'
import { GUEST_STORIES, SoloTurnResponse } from '@ep/contracts'
import { Hono } from 'hono'
import { Redis } from 'ioredis'
import { afterAll, describe, expect, test, vi } from 'vitest'
import { redisDailyCaps } from '../../src/adapters/dailyCaps.ts'
import { parseApiEnv } from '../../src/lib/env.ts'
import { AppError } from '../../src/lib/errors.ts'
import { registerSoloRoutes } from '../../src/routes/solo.ts'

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
const routeDay = `route-${randomUUID()}`

afterAll(async () => {
  if (reachable) {
    await redis.del(
      `ep:cap:mic:${day}`,
      `ep:cap:voice:${day}`,
      `ep:cap:mic:${routeDay}`,
      `ep:cap:voice:${routeDay}`,
    )
  }
  redis.disconnect()
})

describe.skipIf(!reachable)('shared daily mic and voice caps in Redis', () => {
  test('enforces one shared UTC-day cap across multiple server instances with TTL', async () => {
    const limits = { mic: 3, voice: 2 }
    const serverA = redisDailyCaps(redis, limits, { day: () => day })
    const serverB = redisDailyCaps(redis, limits, { day: () => day })

    expect(await serverA.allow('mic')).toBe(true)
    expect(await serverB.allow('mic')).toBe(true)
    expect(await serverA.allow('mic')).toBe(true)
    expect(await serverB.allow('mic')).toBe(false)
    expect(await serverA.allow('mic')).toBe(false)

    // Voice counter is independent from mic counter
    expect(await serverB.allow('voice')).toBe(true)
    expect(await serverA.allow('voice')).toBe(true)
    expect(await serverB.allow('voice')).toBe(false)

    expect(await redis.ttl(`ep:cap:mic:${day}`)).toBeGreaterThan(24 * 60 * 60)
    expect(await redis.ttl(`ep:cap:voice:${day}`)).toBeGreaterThan(24 * 60 * 60)
  })

  test('shares mic and voice daily caps across two independent solo route instances', async () => {
    const env = parseApiEnv({
      VOICE_MODE: 'soniox',
      SONIOX_API_KEY: 'secret-test-key',
      ROOM_TOKEN_SECRET: 'test-only-room-token-placeholder-value',
      BETTER_AUTH_SECRET: 'test-only-auth-secret-placeholder-value',
      DATABASE_URL: 'postgres://ep:ep_dev_password@127.0.0.1:5432/excuse_podium',
      REDIS_URL: 'redis://127.0.0.1:6379',
    })
    const makeServer = () => {
      const app = new Hono<{ Variables: { requestId: string } }>()
      app.use('*', async (c, next) => {
        c.set('requestId', 'req-test')
        await next()
      })
      app.onError((err, c) =>
        err instanceof AppError
          ? c.json({ error: err.code }, err.status)
          : c.json({ error: 'INTERNAL_ERROR' }, 500),
      )
      registerSoloRoutes(app, {
        env,
        fetchFn: async (input) => {
          const url = String(input)
          if (url.includes('temporary-api-key')) return Response.json({ api_key: 'temp:key' })
          return new Response('pcm-bytes')
        },
        getUserId: async (req) => req.headers.get('x-player') ?? 'u-default',
        dailyCaps: redisDailyCaps(redis, { mic: 2, voice: 2 }, { day: () => routeDay }),
      })
      return app
    }

    const appA = makeServer()
    const appB = makeServer()
    const story = GUEST_STORIES[0]

    const openMic = (app: ReturnType<typeof makeServer>, player: string) =>
      app.request(`/api/solo/${story}/mic`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-player': player },
        body: JSON.stringify({ locale: 'th' }),
      })

    expect((await openMic(appA, 'p1')).status).toBe(200)
    expect((await openMic(appB, 'p2')).status).toBe(200)
    expect((await openMic(appA, 'p3')).status).toBe(429)

    const startRes = await appA.request(`/api/solo/${story}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-player': 'p1' },
      body: JSON.stringify({ locale: 'th', move: { kind: 'start' } }),
    })
    const { beats } = SoloTurnResponse.parse(await startRes.json())
    const line = beats.find((b) => b.voice)?.voice ?? ''
    expect(line).not.toBe('')

    const speak = (app: ReturnType<typeof makeServer>, player: string) =>
      app.request(`/api/solo/voice?line=${encodeURIComponent(line)}`, {
        headers: { 'x-player': player },
      })

    expect((await speak(appA, 'p1')).status).toBe(200)
    expect((await speak(appB, 'p2')).status).toBe(200)
    expect((await speak(appB, 'p3')).status).toBe(429)
  })

  test('falls back to local limiter and logs a warning if Redis errors', async () => {
    const warn = vi.fn()
    const brokenRedis = {
      evalsha: vi.fn(async () => {
        throw new Error('ECONNREFUSED')
      }),
      eval: vi.fn(async () => {
        throw new Error('ECONNREFUSED')
      }),
    }
    const caps = redisDailyCaps(
      brokenRedis,
      { mic: 2, voice: 2 },
      { day: () => day, logger: { warn } },
    )

    expect(await caps.allow('mic')).toBe(true)
    expect(await caps.allow('mic')).toBe(true)
    expect(await caps.allow('mic')).toBe(false)
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ cap: 'mic', reason: 'ECONNREFUSED' }),
      'daily_cap_redis_failed',
    )
  })
})
