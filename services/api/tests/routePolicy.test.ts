import { describe, expect, test } from 'vitest'
import { createApp } from '../src/app.ts'
import { InMemoryWalletStore } from '../src/domain/billing.ts'
import {
  hasDeclaredRoutePolicy,
  matchRoutePolicy,
  ROUTE_POLICIES,
} from '../src/domain/routePolicy.ts'
import { parseApiEnv } from '../src/lib/env.ts'
import { createLogger } from '../src/lib/logger.ts'

const baseEnv = parseApiEnv({
  NODE_ENV: 'test',
  APP_ORIGIN: 'http://localhost:5173',
  BETTER_AUTH_URL: 'http://localhost:5173',
  BETTER_AUTH_SECRET: 'a'.repeat(32),
  ROOM_TOKEN_SECRET: 'b'.repeat(32),
  DATABASE_URL: 'postgres://ep:ep@127.0.0.1:5432/ep',
  REDIS_URL: 'redis://127.0.0.1:6379',
  LLM_MODE: 'mock',
  VOICE_MODE: 'mock',
  CREATE_MODE: 'on',
  LIVE_MODE: 'on',
  OPENROUTER_API_KEY: 'sk-or-test-key',
  STORY_VOICE_BUCKET: 'test-bucket',
})

/**
 * Structural invariant test (Encode Lessons in Structure):
 * Every registered API route in `createApp()` MUST have an explicit entry in `ROUTE_POLICIES`
 * declaring its rate-limit tier and request body size limit.
 */
describe('Route Security Policy Coverage', () => {
  test('every registered Hono route in a fully wired app has a declared RoutePolicy', () => {
    const fakePool = {} as import('pg').Pool
    const fakeFiles = {
      read: async () => null,
      save: async () => undefined,
      remove: async () => undefined,
    } as unknown as import('../src/adapters/fileStore.ts').FileStore
    const fakeStore = {} as import('../src/adapters/pubsub.ts').RedisRoomStore
    const fakeHub = {} as import('../src/adapters/pubsub.ts').RoomPubSubHub
    const fakeOpenRooms = {} as import('../src/adapters/openRooms.ts').OpenRoomIndex
    const fakePurse = {
      hold: async () => true,
      settle: async () => undefined,
    }
    const fakeAuth = {
      handler: async () => new Response('ok'),
    } as unknown as import('../src/lib/auth.ts').AuthInstance

    const app = createApp({
      env: baseEnv,
      logger: createLogger('silent'),
      pool: fakePool,
      checkPostgres: async () => ({ ok: true, rttMs: 1 }),
      checkRedis: async () => ({ ok: true, rttMs: 1 }),
      authHandler: async () => new Response('ok'),
      chatPurse: fakePurse,
      files: fakeFiles,
      billing: {
        walletStore: new InMemoryWalletStore(),
        getAuthUserId: async () => 'u1',
      },
      connector: { auth: fakeAuth },
      roomRealtime: {
        store: fakeStore,
        hub: fakeHub,
        openRooms: fakeOpenRooms,
        roomTokenSecret: baseEnv.ROOM_TOKEN_SECRET,
        getHostSession: async () => ({ userId: 'u1' }),
      },
    })

    const missing: string[] = []
    for (const route of app.routes) {
      // Skip Hono middleware entries (`*`, `/*`, `/api/*`, `/.well-known/*` ALL)
      if (
        route.path === '*' ||
        route.path === '/*' ||
        route.path === '/api/*' ||
        (route.method === 'ALL' && route.path === '/.well-known/*')
      ) {
        continue
      }
      if (!hasDeclaredRoutePolicy(route.method, route.path)) {
        missing.push(`${route.method} ${route.path}`)
      }
    }

    expect(missing).toEqual([])
    expect(ROUTE_POLICIES.length).toBeGreaterThan(80)
  })

  test('put /api/library/pictures/:id/style matches 64KB limit before 12MB :pose wildcard', () => {
    const style = matchRoutePolicy('PUT', '/api/library/pictures/abc/style')
    const pose = matchRoutePolicy('PUT', '/api/library/pictures/abc/happy')
    expect(style?.maxBodyBytes).toBe(64 * 1024)
    expect(pose?.maxBodyBytes).toBe(12_000_000)
  })
})
