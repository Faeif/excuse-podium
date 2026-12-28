import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { createRequire } from 'node:module'
import { checkPostgres, createPgPool } from '../../../services/api/src/adapters/postgres.ts'
import { RedisRoomStore, RoomPubSubHub } from '../../../services/api/src/adapters/pubsub.ts'
import {
  checkRedis,
  createRedisClient,
  createRedisSubscriberClient,
} from '../../../services/api/src/adapters/redis.ts'
import { createApp } from '../../../services/api/src/app.ts'
import { createAuth } from '../../../services/api/src/lib/auth.ts'
import { parseApiEnv } from '../../../services/api/src/lib/env.ts'
import { createLogger } from '../../../services/api/src/lib/logger.ts'

const apiRequire = createRequire(new URL('../../../services/api/package.json', import.meta.url))
const { serve } = apiRequire('@hono/node-server')
const loopbackHosts = new Set(['127.0.0.1', 'localhost', '[::1]'])

const env = parseApiEnv({
  NODE_ENV: 'test',
  APP_ORIGIN: process.env.APP_ORIGIN,
  BETTER_AUTH_URL: process.env.APP_ORIGIN,
  API_PORT: process.env.API_PORT,
  DATABASE_URL: process.env.DATABASE_URL,
  REDIS_URL: process.env.REDIS_URL,
  BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
  ROOM_TOKEN_SECRET: randomBytes(32).toString('hex'),
  LLM_MODE: 'mock',
  VOICE_MODE: 'mock',
  PLAY_MODES: process.env.PLAY_MODES,
  CREATE_MODE: process.env.CREATE_MODE,
})

for (const url of [env.APP_ORIGIN, env.DATABASE_URL, env.REDIS_URL]) {
  if (!loopbackHosts.has(new URL(url).hostname)) {
    throw new Error('GP-03 browser fixture requires loopback-only services')
  }
}

const logger = createLogger('silent')
const pool = createPgPool(env.DATABASE_URL, logger)
const pub = createRedisClient(env.REDIS_URL, logger)
const sub = createRedisSubscriberClient(env.REDIS_URL, logger)
const hub = new RoomPubSubHub(pub, sub, logger)
const store = new RedisRoomStore(pub, logger)
const auth = createAuth(pool, env)

if (pub.status !== 'ready') await once(pub, 'ready', { signal: AbortSignal.timeout(5000) })
if (!(await checkPostgres(pool, logger)).ok)
  throw new Error('GP-03 local PostgreSQL is unavailable')

const app = createApp({
  env,
  logger,
  pool,
  billing: {
    getAuthUserId: async (req) =>
      (await auth.api.getSession({ headers: req.headers }))?.user.id ?? null,
  },
  authHandler: (req) => auth.handler(req),
  checkPostgres: () => checkPostgres(pool, logger),
  checkRedis: () => checkRedis(pub, logger),
  roomRealtime: {
    store,
    hub,
    roomTokenSecret: env.ROOM_TOKEN_SECRET,
    getHostSession: async (req) => {
      const session = await auth.api.getSession({ headers: req.headers })
      return session?.user ? { userId: session.user.id } : null
    },
  },
})

const server = serve({ fetch: app.fetch, hostname: '127.0.0.1', port: env.port })
await once(server, 'listening')
console.log('GP-03 loopback API listening on 127.0.0.1:%d', env.port)

async function stop() {
  server.close()
  await hub.close()
  await Promise.all([pub.quit(), pool.end()])
}

process.once('SIGINT', () => void stop())
process.once('SIGTERM', () => void stop())
