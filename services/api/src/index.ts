import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadSpendLimits, loadStoryChatRules } from '@ep/scenarios'
import { serve } from '@hono/node-server'
import { redisAuthStorage, revokeCachedUserSessions } from './adapters/authStorage.ts'
import { chatPurse } from './adapters/chatPurse.ts'
import { PostgresClonedVoiceStore } from './adapters/clonedVoices.ts'
import { scheduleFsmDeadlineTick } from './adapters/cloudTasks.ts'
import { DAILY_CAP_LIMITS, redisDailyCaps } from './adapters/dailyCaps.ts'
import { redisUserDailyQuotas } from './adapters/dailyQuotas.ts'
import { capDailySpend } from './adapters/dailySpend.ts'
import {
  InMemoryRateLimiterStore,
  redisConcurrencyLocks,
  redisRateLimiterStore,
} from './adapters/distributedLimits.ts'
import { PostgresDmHistoryStore } from './adapters/dmHistory.ts'
import { redisDmQuotaStore } from './adapters/dmQuota.ts'
import { redisLiveMeterLeases } from './adapters/liveMeterLease.ts'
import { OpenRoomIndex } from './adapters/openRooms.ts'
import { redisOrderResultStore } from './adapters/orderStore.ts'
import { checkPostgres, createPgPool } from './adapters/postgres.ts'
import { RedisRoomStore, RoomPubSubHub } from './adapters/pubsub.ts'
import { PostgresPushSubscriptionStore } from './adapters/pushSubscriptions.ts'
import { redisRateLimits } from './adapters/rateLimits.ts'
import { checkRedis, createRedisClient, createRedisSubscriberClient } from './adapters/redis.ts'
import { SoloWatchHub } from './adapters/soloWatch.ts'
import { PostgresWalletStore } from './adapters/wallet.ts'
import { createRedisPushGuardStore } from './adapters/webPush.ts'
import { createApp } from './app.ts'
import { setDefaultAiHealthStore } from './domain/aiGateway.ts'
import {
  createDistributedIdempotencyStore,
  createSharedAiHealthStore,
} from './domain/redisGuard.ts'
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
const redisSub = createRedisSubscriberClient(env.REDIS_URL, logger)
const onDeadlineScheduled =
  env.GCP_PROJECT_ID && env.CLOUD_TASKS_QUEUE && env.WORKER_TICK_URL
    ? (roomCode: string, deadlineMs: number) => {
        void scheduleFsmDeadlineTick(roomCode, deadlineMs, {
          gcpProjectId: env.GCP_PROJECT_ID as string,
          location: env.CLOUD_TASKS_LOCATION,
          queue: env.CLOUD_TASKS_QUEUE as string,
          workerTickUrl: env.WORKER_TICK_URL as string,
          serviceAccountEmail:
            env.WORKER_TICK_SA_EMAIL ??
            `sa-ep-worker@${env.GCP_PROJECT_ID as string}.iam.gserviceaccount.com`,
          logger,
        })
      }
    : undefined
const roomStore = new RedisRoomStore(redis, logger, { onDeadlineScheduled })
const openRooms = new OpenRoomIndex(redis)
const pubsubHub = new RoomPubSubHub(redis, redisSub, logger, 250, env.SSE_VOTE_COALESCE_MS)
const soloWatchHub = new SoloWatchHub({ publisher: redis, subscriber: redisSub, logger })
const walletStore = new PostgresWalletStore(pool, { grantSecret: env.BETTER_AUTH_SECRET })
const dmHistoryStore = new PostgresDmHistoryStore(pool)
const clonedVoiceStore = new PostgresClonedVoiceStore(pool)
const pushStore = new PostgresPushSubscriptionStore(pool)
const auth = createAuth(pool, env, {
  limits: redisRateLimits(redis),
  secondaryStorage: redisAuthStorage(redis, logger),
})

// Production schemas are owned by `migrations/*.sql`; skip boot-time DDL locks on Cloud Run cold starts.
if (env.NODE_ENV !== 'production') {
  walletStore.ensureSchema().catch((err) => {
    logger.warn({ err }, 'wallet schema init deferred until first request')
  })
  dmHistoryStore.ensureSchema().catch((err) => {
    logger.warn({ err }, 'dm history schema init deferred until first request')
  })
  clonedVoiceStore.ensureSchema().catch((err) => {
    logger.warn({ err }, 'cloned voices schema init deferred until first request')
  })
  pushStore.ensureSchema().catch((err) => {
    logger.warn({ err }, 'push subscriptions schema init deferred until first request')
  })
}

const getAuthUserId = async (req: Request): Promise<string | null> => {
  const session = await auth.api.getSession({ headers: req.headers })
  return session?.user?.id ?? null
}

const storyChatRules = loadStoryChatRules()
const liveMeterLeases = redisLiveMeterLeases(redis, logger)
const userQuotas = redisUserDailyQuotas(redis, { logger })
const rateLimiter = redisRateLimiterStore(redis, { logger })
const edgeRateLimiter = new InMemoryRateLimiterStore()
const concurrencyLocks = redisConcurrencyLocks(redis, { logger })
const orderResultStore = redisOrderResultStore(redis, logger)
setDefaultAiHealthStore(createSharedAiHealthStore(redis))
const inboxIdempotencyStore = createDistributedIdempotencyStore(redis)

const checkWorkerHeartbeat = async (): Promise<number | null> => {
  const raw = await redis.get('ep:worker:hb:latest')
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as { tsMs?: unknown }
    if (typeof parsed.tsMs !== 'number' || !Number.isFinite(parsed.tsMs)) return null
    return Math.max(0, Math.round((Date.now() - parsed.tsMs) / 1000))
  } catch {
    return null
  }
}

const app = createApp({
  env,
  logger,
  pool,
  checkPostgres: () => checkPostgres(pool, logger),
  checkRedis: () => checkRedis(redis, logger),
  checkWorkerHeartbeat,
  orderResultStore,
  authHandler: (req) => auth.handler(req),
  fetchFn: capDailySpend(redis, loadSpendLimits(), fetch, undefined, logger, env.MAX_INSTANCES),
  chatPurse: chatPurse(redis, storyChatRules.dailyUsd, undefined, storyChatRules.paidDailyUsd),
  dailyCaps: redisDailyCaps(redis, DAILY_CAP_LIMITS, { logger }),
  userQuotas,
  liveMeterLeases,
  rateLimiter,
  edgeRateLimiter,
  concurrencyLocks,
  billing: {
    walletStore,
    getAuthUserId,
  },
  account: {
    revokeUserSessions: (userId) => revokeCachedUserSessions(redis, userId, logger),
  },
  connector: { auth },
  soloWatchHub,
  pushStore,
  pushGuards: createRedisPushGuardStore(redis),
  inboxIdempotencyStore,
  voiceClone: {
    clonedVoiceStore,
    walletStore,
    getAuthUserId,
  },
  liveTalk: {
    isPlayerRevoked: (code, playerId) => roomStore.isPlayerKicked(code, playerId),
    dmQuotaStore: redisDmQuotaStore(redis, { logger }),
    dmHistoryStore,
    walletStore,
    getAuthUserId,
  },
  roomRealtime: {
    store: roomStore,
    hub: pubsubHub,
    openRooms,
    roomTokenSecret: env.ROOM_TOKEN_SECRET,
    getHostSession: async (req) => {
      const userId = await getAuthUserId(req)
      return userId ? { userId } : null
    },
  },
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

  // Close active SSE streams BEFORE server.close() so Cloud Run drains cleanly without 8s hang
  await Promise.allSettled([pubsubHub.close(), soloWatchHub.close()])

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
  await Promise.allSettled([pool.end(), redis.quit(), redisSub.quit()])
  process.exit(0)
}

process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))
