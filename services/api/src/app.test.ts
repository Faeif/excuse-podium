import { describe, expect, test } from 'vitest'
import { createApp } from './app.ts'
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
  test('rejects short secrets and missing DATABASE_URL', () => {
    expect(() => parseApiEnv({ ...baseRawEnv, BETTER_AUTH_SECRET: 'short' })).toThrow()
    expect(() => parseApiEnv({ ...baseRawEnv, DATABASE_URL: '' })).toThrow()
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
  test('GET /healthz returns 200 ok with security headers', async () => {
    const res = await makeApp().request('/healthz')
    expect(res.status).toBe(200)
    expect(res.headers.get('x-content-type-options')).toBe('nosniff')
    expect(res.headers.get('x-request-id')).toBeTruthy()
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
      auth: { emailPassword: true, google: true },
      modes: { llm: 'mock', voice: 'mock' },
    })
    expect(JSON.stringify(body)).not.toContain('gsec')
  })

  test('blocks cross-origin POST mutations with 403 CSRF_ORIGIN_MISMATCH', async () => {
    const app = makeApp()
    const blocked = await app.request('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { origin: 'https://evil.example.com', 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'a@b.com', password: 'secret' }),
    })
    expect(blocked.status).toBe(403)
    expect(await blocked.json()).toEqual({ error: 'CSRF_ORIGIN_MISMATCH' })

    const allowed = await app.request('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { origin: 'http://localhost:5173', 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'a@b.com', password: 'secret' }),
    })
    expect(allowed.status).toBe(200)
  })
})
