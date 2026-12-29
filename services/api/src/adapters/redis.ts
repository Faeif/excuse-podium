import { Redis } from 'ioredis'
import type { Logger } from '../lib/logger.ts'

export function createRedisClient(url: string, logger?: Logger) {
  const redis = new Redis(url, {
    family: 4,
    maxRetriesPerRequest: 2,
    connectTimeout: 8_000,
    commandTimeout: 3_000,
    keepAlive: 15_000,
    enableOfflineQueue: false,
    retryStrategy: (attempt) => Math.min(attempt * 250, 5_000),
  })
  redis.on('error', (err) => {
    logger?.error({ err }, 'redis client error')
  })
  return redis
}

/** Dedicated Redis client for Pub/Sub SUBSCRIBE connections (requires offline queue & no request cap). */
export function createRedisSubscriberClient(url: string, logger?: Logger) {
  const redis = new Redis(url, {
    family: 4,
    maxRetriesPerRequest: null,
    connectTimeout: 8_000,
    keepAlive: 15_000,
    enableOfflineQueue: true,
    retryStrategy: (attempt) => Math.min(attempt * 250, 5_000),
  })
  redis.on('error', (err) => {
    logger?.error({ err }, 'redis subscriber error')
  })
  return redis
}

export async function checkRedis(
  redis: Redis,
  logger?: Logger,
): Promise<{ ok: boolean; rttMs: number }> {
  const start = performance.now()
  try {
    const res = await redis.ping()
    if (res !== 'PONG') {
      return { ok: false, rttMs: Math.round(performance.now() - start) }
    }
    // Verify real command execution (Upstash Free Tier returns PONG even after 500K request lockout).
    await redis.get('ep:healthz:probe')
    return { ok: true, rttMs: Math.round(performance.now() - start) }
  } catch (err) {
    logger?.warn({ err }, 'redis readiness probe failed')
    return { ok: false, rttMs: Math.round(performance.now() - start) }
  }
}
