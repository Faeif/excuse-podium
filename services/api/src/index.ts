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

const rootEnv = resolve(fileURLToPath(new URL('../../../.env', import.meta.url)))
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv)

const env = parseApiEnv(process.env)
const logger = createLogger()
const pool = createPgPool(env.DATABASE_URL)
const redis = createRedisClient(env.REDIS_URL)
const auth = createAuth(pool, env)

const app = createApp({
  env,
  logger,
  checkPostgres: () => checkPostgres(pool),
  checkRedis: () => checkRedis(redis),
  authHandler: (req) => auth.handler(req),
})

const server = serve({ fetch: app.fetch, port: env.API_PORT }, (info) => {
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

const shutdown = async () => {
  logger.info('shutting down api')
  server.close()
  await Promise.allSettled([pool.end(), redis.quit()])
  process.exit(0)
}

process.on('SIGINT', () => void shutdown())
process.on('SIGTERM', () => void shutdown())
