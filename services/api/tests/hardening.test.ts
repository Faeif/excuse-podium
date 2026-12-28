import { describe, expect, test, vi } from 'vitest'
import { revokeCachedUserSessions } from '../src/adapters/authStorage.ts'
import { capDailySpend, DailySpendReachedError } from '../src/adapters/dailySpend.ts'
import {
  InMemoryConcurrencyLockStore,
  InMemoryRateLimiterStore,
} from '../src/adapters/distributedLimits.ts'
import { redisRateLimits } from '../src/adapters/rateLimits.ts'
import { createApp } from '../src/app.ts'
import { extractClientIp } from '../src/domain/clientIp.ts'
import { signPlayerToken } from '../src/domain/roomToken.ts'
import { createBulkhead } from '../src/lib/bulkhead.ts'
import { parseApiEnv } from '../src/lib/env.ts'
import { createLogger } from '../src/lib/logger.ts'
import { createSseSlotTracker } from '../src/lib/sseSlots.ts'

const ROOM_SECRET = 'room-secret-for-hardening-tests-32!!'

function makeEnv(extra: Record<string, string> = {}) {
  return parseApiEnv({
    NODE_ENV: 'test',
    APP_ORIGIN: 'http://localhost:5173',
    BETTER_AUTH_URL: 'http://localhost:5173',
    BETTER_AUTH_SECRET: 'better-auth-secret-32-chars-minimum!!',
    ROOM_TOKEN_SECRET: ROOM_SECRET,
    DATABASE_URL: 'postgres://localhost/test',
    REDIS_URL: 'redis://localhost:6379',
    LLM_MODE: 'mock',
    VOICE_MODE: 'mock',
    ...extra,
  })
}

describe('extractClientIp anti-spoofing', () => {
  test('never trusts leftmost X-Forwarded-For hop; reads rightmost proxy-appended hop', () => {
    const req = new Request('https://api.example/test', {
      headers: { 'x-forwarded-for': '198.51.100.99, 203.0.113.42' },
    })
    expect(extractClientIp(req, { isProd: true })).toBe('203.0.113.42')
  })

  test('ignores forged X-Real-IP in production when proxy secret is missing or mismatched', () => {
    const req = new Request('https://api.example/test', {
      headers: {
        'x-real-ip': '198.51.100.1',
        'x-forwarded-for': '198.51.100.1, 203.0.113.77',
      },
    })
    expect(extractClientIp(req, { isProd: true })).toBe('203.0.113.77')
    expect(extractClientIp(req, { isProd: true, proxySecret: 'top-secret-proxy-key' })).toBe(
      '203.0.113.77',
    )

    const forgedSecretReq = new Request('https://api.example/test', {
      headers: {
        'x-real-ip': '198.51.100.1',
        'x-ep-proxy-secret': 'wrong-secret',
        'x-forwarded-for': '203.0.113.77',
      },
    })
    expect(
      extractClientIp(forgedSecretReq, { isProd: true, proxySecret: 'top-secret-proxy-key' }),
    ).toBe('203.0.113.77')
  })

  test('trusts X-Real-IP when verified proxy secret matches', () => {
    const req = new Request('https://api.example/test', {
      headers: {
        'x-real-ip': '203.0.113.55',
        'x-ep-proxy-secret': 'top-secret-proxy-key',
        'x-forwarded-for': '10.0.0.1, 35.191.0.2',
      },
    })
    expect(extractClientIp(req, { isProd: true, proxySecret: 'top-secret-proxy-key' })).toBe(
      '203.0.113.55',
    )
  })
})

describe('Global API perimeter hardening', () => {
  test('rejects oversized bodies (>64KB) on routes without bespoke bodyLimit with 413', async () => {
    const app = createApp({
      env: makeEnv(),
      logger: createLogger('silent'),
      checkPostgres: async () => ({ ok: true, rttMs: 1 }),
      checkRedis: async () => ({ ok: true, rttMs: 1 }),
      authHandler: async () => Response.json({ ok: true }),
    })

    const huge = JSON.stringify({ pad: 'a'.repeat(80 * 1024) })
    const res = await app.request('/api/rooms', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:5173',
      },
      body: huge,
    })
    expect(res.status).toBe(413)
    expect(await res.json()).toEqual({ error: 'BAD_REQUEST' })
  })

  test('emits standard RateLimit-* headers and 429 Retry-After when perimeter limit exceeded', async () => {
    const limiter = new InMemoryRateLimiterStore()
    // Pre-exhaust the catalog bucket for test IP using a tight mock wrapper
    const tightLimiter = {
      consume: (bucket: string, key: string, _limit: number, windowMs: number) =>
        limiter.consume(bucket, key, 2, windowMs),
    }

    const app = createApp({
      env: makeEnv(),
      logger: createLogger('silent'),
      checkPostgres: async () => ({ ok: true, rttMs: 1 }),
      checkRedis: async () => ({ ok: true, rttMs: 1 }),
      authHandler: async () => Response.json({ ok: true }),
      rateLimiter: tightLimiter,
    })

    const headers = { 'x-forwarded-for': '203.0.113.10' }
    const r1 = await app.request('/api/cases', { headers })
    expect(r1.status).toBe(200)
    expect(r1.headers.get('ratelimit-limit')).toBe('2')
    expect(r1.headers.get('ratelimit-remaining')).toBe('1')

    const r2 = await app.request('/api/cases', { headers })
    expect(r2.status).toBe(200)
    expect(r2.headers.get('ratelimit-remaining')).toBe('0')

    const r3 = await app.request('/api/cases', { headers })
    expect(r3.status).toBe(429)
    expect(Number(r3.headers.get('retry-after'))).toBeGreaterThanOrEqual(1)
    expect(await r3.json()).toEqual({ error: 'RATE_LIMITED' })
  })

  test('memoizes and coalesces /readyz probes when readyCacheMs > 0', async () => {
    let pgCalls = 0
    let redisCalls = 0
    const app = createApp({
      env: makeEnv(),
      logger: createLogger('silent'),
      readyCacheMs: 2_000,
      checkPostgres: async () => {
        pgCalls += 1
        return { ok: true, rttMs: 2 }
      },
      checkRedis: async () => {
        redisCalls += 1
        return { ok: true, rttMs: 1 }
      },
      authHandler: async () => Response.json({ ok: true }),
    })

    const results = await Promise.all(Array.from({ length: 10 }, () => app.request('/readyz')))
    for (const res of results) expect(res.status).toBe(200)
    expect(pgCalls).toBe(1)
    expect(redisCalls).toBe(1)
  })
})

describe('SSE per-actor and per-instance connection caps', () => {
  test('enforces per-actor cap (429 + Retry-After) and ignores spoofed leftmost XFF', async () => {
    const subs = new Set<{ close: () => void }>()
    const fakeStore = {
      getSnapshot: async () => ({
        code: 'R327',
        mode: 'party',
        locale: 'th',
        stageId: 'classroom-r301',
        phase: 'LOBBY',
        seq: 1,
        serverNow: Date.now(),
        phaseEndsAt: null,
        players: [{ id: 'p_1', seat: 1, role: 'defendant', displayName: 'A', connected: true }],
        activeDefendantSeat: null,
        readyPlayerIds: [],
        sabotageRound: 0,
        challengeRound: 0,
        challengeSelections: [],
        recordingSeats: [],
        believabilityPole: 0,
        sabotageCards: [],
        scores: [],
        episodeRun: null,
        rules: {} as never,
      }),
      isPlayerKicked: async () => false,
    } as unknown as import('../src/adapters/pubsub.ts').RedisRoomStore

    const fakeHub = {
      subscribe: async (_code: string, sub: { close: () => void }) => {
        subs.add(sub)
      },
      unsubscribe: async (_code: string, sub: { close: () => void }) => {
        subs.delete(sub)
      },
    } as unknown as import('../src/adapters/pubsub.ts').RoomPubSubHub

    const app = createApp({
      env: makeEnv(),
      logger: createLogger('silent'),
      checkPostgres: async () => ({ ok: true, rttMs: 1 }),
      checkRedis: async () => ({ ok: true, rttMs: 1 }),
      authHandler: async () => Response.json({ ok: true }),
      roomRealtime: {
        store: fakeStore,
        hub: fakeHub,
        roomTokenSecret: ROOM_SECRET,
        getHostSession: async () => null,
        maxConnectionsPerActor: 2,
        maxConnectionsPerIp: 100,
        maxConnectionsPerInstance: 100,
      },
    })

    const token = signPlayerToken(
      {
        roomCode: 'R327',
        playerId: 'p_1',
        seat: 1,
        role: 'defendant',
        exp: Math.floor(Date.now() / 1000) + 3600,
      },
      ROOM_SECRET,
    )

    const c1 = new AbortController()
    const c2 = new AbortController()
    const r1 = await app.request('/api/rooms/R327/stream', {
      headers: { authorization: `Bearer ${token}`, 'x-forwarded-for': '1.1.1.1, 203.0.113.9' },
      signal: c1.signal,
    })
    const r2 = await app.request('/api/rooms/R327/stream', {
      headers: { authorization: `Bearer ${token}`, 'x-forwarded-for': '2.2.2.2, 203.0.113.9' },
      signal: c2.signal,
    })
    expect(r1.status).toBe(200)
    expect(r2.status).toBe(200)

    const r3 = await app.request('/api/rooms/R327/stream', {
      headers: { authorization: `Bearer ${token}`, 'x-forwarded-for': '3.3.3.3, 203.0.113.9' },
    })
    expect(r3.status).toBe(429)
    expect(r3.headers.get('retry-after')).toBe('5')

    c1.abort()
    c2.abort()
    await r1.body?.cancel()
    await r2.body?.cancel()
  })

  test('sheds SSE connections with 503 LOAD_SHEDDED when per-instance cap is reached', async () => {
    const fakeStore = {
      getSnapshot: async () => ({
        code: 'R327',
        mode: 'party',
        locale: 'th',
        stageId: 'classroom-r301',
        phase: 'LOBBY',
        seq: 1,
        serverNow: Date.now(),
        phaseEndsAt: null,
        players: [
          { id: 'p_1', seat: 1, role: 'defendant', displayName: 'A', connected: true },
          { id: 'p_2', seat: 2, role: 'defendant', displayName: 'B', connected: true },
        ],
        activeDefendantSeat: null,
        readyPlayerIds: [],
        sabotageRound: 0,
        challengeRound: 0,
        challengeSelections: [],
        recordingSeats: [],
        believabilityPole: 0,
        sabotageCards: [],
        scores: [],
        episodeRun: null,
        rules: {} as never,
      }),
      isPlayerKicked: async () => false,
    } as unknown as import('../src/adapters/pubsub.ts').RedisRoomStore

    const fakeHub = {
      subscribe: async () => undefined,
      unsubscribe: async () => undefined,
    } as unknown as import('../src/adapters/pubsub.ts').RoomPubSubHub

    const app = createApp({
      env: makeEnv(),
      logger: createLogger('silent'),
      checkPostgres: async () => ({ ok: true, rttMs: 1 }),
      checkRedis: async () => ({ ok: true, rttMs: 1 }),
      authHandler: async () => Response.json({ ok: true }),
      roomRealtime: {
        store: fakeStore,
        hub: fakeHub,
        roomTokenSecret: ROOM_SECRET,
        getHostSession: async () => null,
        maxConnectionsPerActor: 4,
        maxConnectionsPerIp: 100,
        maxConnectionsPerInstance: 1,
      },
    })

    const t1 = signPlayerToken(
      {
        roomCode: 'R327',
        playerId: 'p_1',
        seat: 1,
        role: 'defendant',
        exp: Math.floor(Date.now() / 1000) + 3600,
      },
      ROOM_SECRET,
    )
    const t2 = signPlayerToken(
      {
        roomCode: 'R327',
        playerId: 'p_2',
        seat: 2,
        role: 'defendant',
        exp: Math.floor(Date.now() / 1000) + 3600,
      },
      ROOM_SECRET,
    )

    const c1 = new AbortController()
    const r1 = await app.request('/api/rooms/R327/stream', {
      headers: { authorization: `Bearer ${t1}`, 'x-forwarded-for': '203.0.113.11' },
      signal: c1.signal,
    })
    expect(r1.status).toBe(200)

    const r2 = await app.request('/api/rooms/R327/stream', {
      headers: { authorization: `Bearer ${t2}`, 'x-forwarded-for': '203.0.113.12' },
    })
    expect(r2.status).toBe(503)
    expect(r2.headers.get('retry-after')).toBe('5')
    expect(await r2.json()).toEqual({ error: 'LOAD_SHEDDED' })

    c1.abort()
    await r1.body?.cancel()
  })
})

describe('Distributed locks, bulkheads, and resilient fallbacks', () => {
  test('ConcurrencyLockStore prevents overlapping work and releases safely by owner token', async () => {
    const locks = new InMemoryConcurrencyLockStore()
    const t1 = await locks.acquire('story-chat', 'user-1', 5_000)
    expect(t1).toBeTruthy()
    expect(await locks.acquire('story-chat', 'user-1', 5_000)).toBeNull()
    // Wrong token cannot release someone else's lock
    await locks.release('story-chat', 'user-1', 'wrong-token')
    expect(await locks.acquire('story-chat', 'user-1', 5_000)).toBeNull()
    // Real owner token releases cleanly
    await locks.release('story-chat', 'user-1', t1 ?? '')
    expect(await locks.acquire('story-chat', 'user-1', 5_000)).toBeTruthy()
  })

  test('Bulkhead sheds excess concurrent operations with 503 + Retry-After', async () => {
    const bulkhead = createBulkhead(2, 3)
    let release!: () => void
    const gate = new Promise<void>((r) => {
      release = r
    })

    const p1 = bulkhead.run(() => gate)
    const p2 = bulkhead.run(() => gate)
    expect(bulkhead.inFlight()).toBe(2)

    await expect(bulkhead.run(async () => 'blocked')).rejects.toMatchObject({
      status: 503,
      headers: { 'Retry-After': '3' },
    })

    release()
    await Promise.all([p1, p2])
    expect(bulkhead.inFlight()).toBe(0)
  })

  test('redisRateLimits falls back to bounded local limiter instead of wide-open fail-open', async () => {
    const broken = {
      multi: () => ({
        incr: () => broken.multi(),
        expire: () => broken.multi(),
        ttl: () => broken.multi(),
        exec: () => Promise.reject(new Error('redis down')),
      }),
    }
    const store = redisRateLimits(broken as never)
    expect((await store.consume('u1', { window: 30, max: 2 })).allowed).toBe(true)
    expect((await store.consume('u1', { window: 30, max: 2 })).allowed).toBe(true)
    const third = await store.consume('u1', { window: 30, max: 2 })
    expect(third.allowed).toBe(false)
    expect(third.retryAfter).toBeGreaterThanOrEqual(1)
  })

  test('capDailySpend degrades to local cap on Redis failure instead of crashing 500', async () => {
    const brokenRedis = {
      evalsha: vi.fn(async () => {
        throw new Error('ECONNREFUSED')
      }),
      eval: vi.fn(async () => {
        throw new Error('ECONNREFUSED')
      }),
    }
    const provider = vi.fn<typeof fetch>(async () => new Response('ok'))
    const guarded = capDailySpend(
      brokenRedis,
      { dailyUsd: 0.016, usdPerCall: { 'paid.example': 0.002 } },
      provider,
      () => '2026-12-28',
    )

    // Local fallback caps at dailyUsd / 4 = 0.004 (2 calls) so 4 Cloud Run instances never exceed 1x cap
    await guarded('https://paid.example/a')
    await guarded('https://paid.example/b')
    await expect(guarded('https://paid.example/c')).rejects.toThrow(DailySpendReachedError)
    expect(provider).toHaveBeenCalledTimes(2)
  })

  test('redisRateLimits falls back on per-command MULTI error instead of failing wide open', async () => {
    const partialError = {
      multi: () => ({
        incr: () => partialError.multi(),
        expire: () => partialError.multi(),
        ttl: () => partialError.multi(),
        exec: async () => [
          [new Error('ERR syntax error'), null],
          [null, 1],
          [null, 30],
        ],
      }),
    }
    const store = redisRateLimits(partialError as never)
    expect((await store.consume('u1', { window: 30, max: 1 })).allowed).toBe(true)
    expect((await store.consume('u1', { window: 30, max: 1 })).allowed).toBe(false)
  })

  test('strips forged x-ep-client-ip and stamps verified IP before authHandler', async () => {
    let seenIp: string | null = null
    const app = createApp({
      env: makeEnv({
        NODE_ENV: 'production',
        APP_ORIGIN: 'https://app.example.com',
        BETTER_AUTH_URL: 'https://app.example.com',
      }),
      logger: createLogger('silent'),
      checkPostgres: async () => ({ ok: true, rttMs: 1 }),
      checkRedis: async () => ({ ok: true, rttMs: 1 }),
      authHandler: async (req) => {
        seenIp = req.headers.get('x-ep-client-ip')
        return Response.json({ ok: true })
      },
    })

    const res = await app.request('/api/auth/get-session', {
      headers: {
        'x-ep-client-ip': '198.51.100.1',
        'x-forwarded-for': '198.51.100.1, 203.0.113.88',
      },
    })
    expect(res.status).toBe(200)
    expect(seenIp).toBe('203.0.113.88')
  })

  test('rate-limits unmatched 404 paths under /api/* so random path scans cannot flood API', async () => {
    const backing = new InMemoryRateLimiterStore()
    const app = createApp({
      env: makeEnv(),
      logger: createLogger('silent'),
      checkPostgres: async () => ({ ok: true, rttMs: 1 }),
      checkRedis: async () => ({ ok: true, rttMs: 1 }),
      authHandler: async () => Response.json({ ok: true }),
      rateLimiter: {
        consume: (bucket, key, limit, windowMs) =>
          backing.consume(bucket, key, bucket === 'unknown:404' ? 2 : limit, windowMs),
      },
    })

    const headers = { 'x-forwarded-for': '203.0.113.99' }
    expect((await app.request('/api/does-not-exist-1', { headers })).status).toBe(404)
    expect((await app.request('/api/does-not-exist-2', { headers })).status).toBe(404)
    expect((await app.request('/api/does-not-exist-3', { headers })).status).toBe(429)
  })

  test('revokeCachedUserSessions deletes cached tokens and writes revocation watermark', async () => {
    const kv = new Map<string, string>([
      ['ep:auth:active-sessions-user-9', JSON.stringify([{ token: 'tok-a' }, { token: 'tok-b' }])],
      ['ep:auth:tok-a', '{"session":{"id":"1"}}'],
      ['ep:auth:tok-b', '{"session":{"id":"2"}}'],
    ])
    const fakeRedis = {
      get: async (k: string) => kv.get(k) ?? null,
      set: async (k: string, v: string) => {
        kv.set(k, v)
        return 'OK' as const
      },
      del: async (...keys: string[]) => {
        for (const k of keys) kv.delete(k)
        return keys.length
      },
    }
    await revokeCachedUserSessions(fakeRedis as never, 'user-9')
    expect(kv.has('ep:auth:tok-a')).toBe(false)
    expect(kv.has('ep:auth:tok-b')).toBe(false)
    expect(kv.has('ep:auth:active-sessions-user-9')).toBe(false)
    expect(Number(kv.get('ep:auth:revoked-sessions-before-user-9'))).toBeGreaterThan(0)
  })

  test('SseSlotTracker enforces combined cap and release is idempotent', () => {
    const tracker = createSseSlotTracker(2)
    const s1 = tracker.tryAcquire({ ip: '1.1.1.1', maxPerIp: 10, actorKey: 'a1', maxPerActor: 2 })
    const s2 = tracker.tryAcquire({ ip: '1.1.1.2', maxPerIp: 10 })
    const s3 = tracker.tryAcquire({ ip: '1.1.1.3', maxPerIp: 10 })
    expect(s1.ok).toBe(true)
    expect(s2.ok).toBe(true)
    expect(s3).toEqual({ ok: false, reason: 'instance_cap' })
    if (s1.ok) {
      s1.release()
      s1.release()
    }
    expect(tracker.activeTotal()).toBe(1)
  })
})
