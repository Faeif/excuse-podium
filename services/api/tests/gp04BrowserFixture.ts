import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { serve } from '@hono/node-server'
import { RedisRoomStore, RoomPubSubHub } from '../src/adapters/pubsub.ts'
import { createRedisClient, createRedisSubscriberClient } from '../src/adapters/redis.ts'
import { createApp } from '../src/app.ts'
import { parseApiEnv } from '../src/lib/env.ts'
import { createLogger } from '../src/lib/logger.ts'

export const gp04HostCookie = { name: 'gp04-fixture-host', value: 'host' }

export async function startGp04BrowserFixture(apiPort: number, appOrigin: string) {
  const redisUrl = process.env.GP04_REDIS_URL ?? 'redis://127.0.0.1:6379/14'
  const host = 'gp04-browser-test-host'
  const tokenSecret = 'gp04 fixture room tokens for local tests'
  const logger = createLogger('silent')
  const pub = createRedisClient(redisUrl, logger)
  const sub = createRedisSubscriberClient(redisUrl, logger)
  if (pub.status !== 'ready') {
    await new Promise<void>((resolve, reject) => {
      pub.once('ready', resolve)
      pub.once('error', reject)
    })
  }
  await pub.ping()
  const hub = new RoomPubSubHub(pub, sub, logger)
  const store = new RedisRoomStore(pub, logger)
  const app = createApp({
    env: parseApiEnv({
      NODE_ENV: 'test',
      APP_ORIGIN: appOrigin,
      BETTER_AUTH_URL: appOrigin,
      BETTER_AUTH_SECRET: 'gp04 local integration fixture only',
      ROOM_TOKEN_SECRET: tokenSecret,
      DATABASE_URL: 'postgres://127.0.0.1/fixture',
      REDIS_URL: redisUrl,
      LLM_MODE: 'mock',
      VOICE_MODE: 'mock',
    }),
    logger,
    authHandler: async () => Response.json(null),
    checkPostgres: async () => ({ ok: true, rttMs: 0 }),
    checkRedis: async () => ({ ok: true, rttMs: 0 }),
    roomRealtime: {
      store,
      hub,
      roomTokenSecret: tokenSecret,
      getHostSession: async (request) =>
        request.headers
          .get('cookie')
          ?.split('; ')
          .includes(`${gp04HostCookie.name}=${gp04HostCookie.value}`)
          ? { userId: host }
          : null,
    },
  })
  const workerProject = fileURLToPath(new URL('../../worker/', import.meta.url))
  const worker = spawn(
    'uv',
    ['run', '--project', workerProject, 'python', 'tests/gp04_browser_ticker.py', redisUrl],
    { cwd: workerProject, stdio: 'inherit', windowsHide: true },
  )
  const server = await new Promise<ReturnType<typeof serve>>((resolve, reject) => {
    const service = serve({ fetch: app.fetch, port: apiPort, hostname: '127.0.0.1' }, () =>
      resolve(service),
    )
    service.once('error', reject)
    worker.once('error', reject)
  })
  return async () => {
    worker.kill()
    await hub.close()
    server.close()
    await pub.quit()
  }
}
