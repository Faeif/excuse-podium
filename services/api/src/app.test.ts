import { describe, expect, test } from 'vitest'
import { createApp } from './app.ts'
import { sanitizeRequestId } from './domain/security.ts'
import { parseApiEnv } from './lib/env.ts'
import { createLogger } from './lib/logger.ts'

const baseRawEnv = {
  NODE_ENV: 'test',
  APP_ORIGIN: 'http://localhost:5173',
  BETTER_AUTH_URL: 'http://localhost:5173',
  BETTER_AUTH_SECRET: 'a'.repeat(32),
  ROOM_TOKEN_SECRET: 'b'.repeat(32),
  DATABASE_URL: 'postgres://ep:ep@127.0.0.1:5432/ep',
  REDIS_URL: 'redis://127.0.0.1:6379',
  LLM_MODE: 'mock',
  VOICE_MODE: 'mock',
}

function makeApp(overrides?: {
  pgOk?: boolean
  redisOk?: boolean
  extraEnv?: Record<string, string>
}) {
  const env = parseApiEnv({ ...baseRawEnv, ...overrides?.extraEnv })
  return createApp({
    env,
    logger: createLogger('silent'),
    checkPostgres: async () => ({ ok: overrides?.pgOk ?? true, rttMs: 2 }),
    checkRedis: async () => ({ ok: overrides?.redisOk ?? true, rttMs: 1 }),
    authHandler: async () => Response.json({ session: null }),
  })
}

describe('parseApiEnv', () => {
  test('rejects short, whitespace-only secrets, non-http origins, and http origins in production', () => {
    expect(() => parseApiEnv({ ...baseRawEnv, BETTER_AUTH_SECRET: 'short' })).toThrow()
    expect(() => parseApiEnv({ ...baseRawEnv, BETTER_AUTH_SECRET: ' '.repeat(40) })).toThrow()
    expect(() => parseApiEnv({ ...baseRawEnv, DATABASE_URL: '' })).toThrow()
    expect(() => parseApiEnv({ ...baseRawEnv, APP_ORIGIN: 'ftp://example.com' })).toThrow()
    expect(() =>
      parseApiEnv({
        ...baseRawEnv,
        NODE_ENV: 'production',
        APP_ORIGIN: 'http://insecure.example.com',
        BETTER_AUTH_URL: 'https://ok.example.com',
      }),
    ).toThrow()
  })

  test('normalizes origins with trailing slashes/paths and prefers Cloud Run PORT over API_PORT', () => {
    const env = parseApiEnv({
      ...baseRawEnv,
      APP_ORIGIN: 'https://podium.example.com/lobby/',
      BETTER_AUTH_URL: 'https://podium.example.com/api/auth',
      PORT: '8080',
      API_PORT: '3001',
    })
    expect(env.APP_ORIGIN).toBe('https://podium.example.com')
    expect(env.BETTER_AUTH_URL).toBe('https://podium.example.com')
    expect(env.port).toBe(8080)
  })

  test('detects googleAuthEnabled only when both client id and secret exist', () => {
    expect(parseApiEnv(baseRawEnv).googleAuthEnabled).toBe(false)
    expect(parseApiEnv({ ...baseRawEnv, GOOGLE_CLIENT_ID: 'id' }).googleAuthEnabled).toBe(false)
    expect(
      parseApiEnv({ ...baseRawEnv, GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'sec' })
        .googleAuthEnabled,
    ).toBe(true)
  })
})

describe('API routes & security boundaries', () => {
  test('GET /healthz returns 200 ok with security headers and sanitized request id', async () => {
    const res = await makeApp().request('/healthz', {
      headers: { 'x-request-id': 'bad header value!' },
    })
    expect(res.status).toBe(200)
    expect(res.headers.get('x-content-type-options')).toBe('nosniff')
    expect(res.headers.get('content-security-policy')).toBe("frame-ancestors 'none'")
    expect(res.headers.get('x-request-id')).not.toBe('bad header value!')
    expect(sanitizeRequestId('req_123.abc-456')).toBe('req_123.abc-456')
    expect(await res.json()).toMatchObject({ ok: true })
  })

  test('GET /readyz returns 200 when Postgres + Redis are healthy and 503 when degraded', async () => {
    const okRes = await makeApp({ pgOk: true, redisOk: true }).request('/readyz')
    expect(okRes.status).toBe(200)
    expect(await okRes.json()).toMatchObject({
      ok: true,
      postgres: { ok: true },
      redis: { ok: true },
      llmMode: 'mock',
    })

    const badRes = await makeApp({ pgOk: true, redisOk: false }).request('/readyz')
    expect(badRes.status).toBe(503)
    expect(await badRes.json()).toMatchObject({ ok: false, redis: { ok: false } })
  })

  test('GET /api/config exposes feature flags and auth capabilities without secrets', async () => {
    const res = await makeApp({
      extraEnv: {
        PLAY_MODES: 'party,solo',
        LIVE_MODE: 'on',
        GOOGLE_CLIENT_ID: 'gid',
        GOOGLE_CLIENT_SECRET: 'gsec',
      },
    }).request('/api/config')
    expect(res.status).toBe(200)
    const body = (await res.json()) as Record<string, unknown>
    expect(body).toEqual({
      flags: { playModes: ['party', 'solo'], liveMode: 'on', createMode: 'off' },
      auth: { emailPassword: true, google: true, mail: false },
      modes: { llm: 'mock', voice: 'mock' },
    })
    expect(JSON.stringify(body)).not.toContain('gsec')
  })

  test('enforces Origin and Sec-Fetch-Site CSRF protection on cookie mutations', async () => {
    const app = makeApp()

    // Cross-origin Origin header rejected
    const badOrigin = await app.request('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { origin: 'https://evil.example.com', 'content-type': 'application/json' },
      body: '{}',
    })
    expect(badOrigin.status).toBe(403)

    // Cross-site Sec-Fetch-Site rejected even without Origin
    const crossSite = await app.request('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'sec-fetch-site': 'cross-site', cookie: 'session=abc' },
      body: '{}',
    })
    expect(crossSite.status).toBe(403)

    // Cookie mutation missing both Origin and same-origin Sec-Fetch-Site rejected
    const missingOriginWithCookie = await app.request('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { cookie: 'session=abc', 'content-type': 'application/json' },
      body: '{}',
    })
    expect(missingOriginWithCookie.status).toBe(403)

    // Same-origin Sec-Fetch-Site with Cookie allowed
    const sameOriginCookie = await app.request('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'sec-fetch-site': 'same-origin', cookie: 'session=abc' },
      body: '{}',
    })
    expect(sameOriginCookie.status).toBe(200)

    // Matching Origin header allowed
    const allowedOrigin = await app.request('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { origin: 'http://localhost:5173', 'content-type': 'application/json' },
      body: '{}',
    })
    expect(allowedOrigin.status).toBe(200)
  })
})
