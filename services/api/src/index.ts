import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { serve } from '@hono/node-server'
import { checkPostgres, createPgPool } from './adapters/postgres.ts'
import { checkRedis, createRedisClient } from './adapters/redis.ts'
import { createApp } from './app.ts'
import { createAuth } from './lib/auth.ts'
import { parseApiEnv } from './lib/env.ts'
import { createLogger } from './lib/logger.ts'

if (process.env.NODE_ENV !== 'production') {
  const rootEnv = resolve(fileURLToPath(new URL('../../../.env', import.meta.url)))
  if (existsSync(rootEnv)) {
    try {
      process.loadEnvFile(rootEnv)
    } catch (err) {
      console.warn('failed to load local .env:', err)
    }
  }
}

const env = parseApiEnv(process.env)
const logger = createLogger()
const pool = createPgPool(env.DATABASE_URL, logger)
const redis = createRedisClient(env.REDIS_URL, logger)
const auth = createAuth(pool, env)

const app = createApp({
  env,
  logger,
  checkPostgres: () => checkPostgres(pool, logger),
  checkRedis: () => checkRedis(redis, logger),
  authHandler: (req) => auth.handler(req),
})

const server = serve({ fetch: app.fetch, port: env.port }, (info) => {
  logger.info(
    {
      port: info.port,
      llmMode: env.LLM_MODE,
      voiceMode: env.VOICE_MODE,
      googleAuthEnabled: env.googleAuthEnabled,
      flags: env.flags,
    },
    'api listening',
  )
})

const SHUTDOWN_TIMEOUT_MS = 8_000
let shuttingDown = false

const shutdown = async (signal: string) => {
  if (shuttingDown) return
  shuttingDown = true
  logger.info({ signal }, 'shutting down api')

  const closeServer = new Promise<void>((resolveClose) => {
    server.close(() => resolveClose())
  })
  const forceTimer = setTimeout(() => {
    logger.warn('shutdown deadline reached; closing active connections')
    if ('closeAllConnections' in server && typeof server.closeAllConnections === 'function') {
      server.closeAllConnections()
    }
  }, SHUTDOWN_TIMEOUT_MS)

  await Promise.race([
    closeServer,
    new Promise<void>((r) => setTimeout(r, SHUTDOWN_TIMEOUT_MS + 200)),
  ])
  clearTimeout(forceTimer)
  await Promise.allSettled([pool.end(), redis.quit()])
  process.exit(0)
}

process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))
