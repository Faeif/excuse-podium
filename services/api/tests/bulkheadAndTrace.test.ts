import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.ts'
import { parseApiEnv } from '../src/lib/env.ts'
import { createLogger } from '../src/lib/logger.ts'
import { parseTraceparent, resolveTraceContext } from '../src/lib/trace.ts'

function baseEnv(overrides: Record<string, string> = {}) {
  return parseApiEnv({
    NODE_ENV: 'test',
    DATABASE_URL: 'postgres://ep:ep@127.0.0.1:5432/ep',
    REDIS_URL: 'redis://127.0.0.1:6379',
    BETTER_AUTH_SECRET: 'a'.repeat(32),
    ROOM_TOKEN_SECRET: 'b'.repeat(32),
    ...overrides,
  })
}

describe('W3C traceparent propagation and API_ROLE bulkhead', () => {
  it('parses valid W3C traceparent and propagates traceId to child spans', () => {
    const incoming = '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01'
    const parsed = parseTraceparent(incoming)
    expect(parsed?.traceId).toBe('4bf92f3577b34da6a3ce929d0e0e4736')

    const child = resolveTraceContext(incoming)
    expect(child.traceId).toBe('4bf92f3577b34da6a3ce929d0e0e4736')
    expect(child.spanId).not.toBe('00f067aa0ba902b7')
    expect(child.traceparent).toMatch(/^00-4bf92f3577b34da6a3ce929d0e0e4736-[0-9a-f]{16}-01$/)
  })

  it('rejects all-zero trace/span IDs and generates a fresh trace context', () => {
    expect(parseTraceparent('00-00000000000000000000000000000000-00f067aa0ba902b7-01')).toBeNull()
    const fresh = resolveTraceContext(undefined)
    expect(fresh.traceId).toMatch(/^[0-9a-f]{32}$/)
  })

  it('isolates studio routes when API_ROLE=realtime and preserves traceparent response header', async () => {
    const app = createApp({
      env: baseEnv({ API_ROLE: 'realtime', CREATE_MODE: 'on' }),
      logger: createLogger('silent'),
      checkPostgres: async () => ({ ok: true, rttMs: 1 }),
      checkRedis: async () => ({ ok: true, rttMs: 1 }),
      checkWorkerHeartbeat: async () => 4,
      authHandler: async () => new Response('ok'),
    })

    const incoming = '00-11112222333344445555666677778888-9999aaaabbbbcccc-01'
    const ready = await app.request('/readyz', { headers: { traceparent: incoming } })
    expect(ready.status).toBe(200)
    expect(ready.headers.get('traceparent')).toMatch(
      /^00-11112222333344445555666677778888-[0-9a-f]{16}-01$/,
    )
    const body = (await ready.json()) as { workerHeartbeatAgeSec?: number | null }
    expect(body.workerHeartbeatAgeSec).toBe(4)

    // Studio chat route is NOT registered on realtime-only service
    const studioRes = await app.request('/api/create/chat/models')
    expect(studioRes.status).toBe(404)
  })
})
