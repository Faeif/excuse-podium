import { createHash } from 'node:crypto'
import type { SecondaryStorage } from 'better-auth'
import type { Redis } from 'ioredis'
import type { Logger } from '../lib/logger.ts'

export type AuthSecondaryStorage = SecondaryStorage

const PREFIX = 'ep:auth:'
const DEFAULT_TTL_SECONDS = 7 * 24 * 60 * 60

const GET_AND_DELETE_LUA = `
local val = redis.call('GET', KEYS[1])
if val then
  redis.call('DEL', KEYS[1])
end
return val
`
const GET_AND_DELETE_SHA = createHash('sha1').update(GET_AND_DELETE_LUA).digest('hex')

const INCREMENT_LUA = `
local n = redis.call('INCR', KEYS[1])
if n == 1 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1]))
end
return n
`
const INCREMENT_SHA = createHash('sha1').update(INCREMENT_LUA).digest('hex')

/**
 * Redis-backed secondary storage for Better Auth sessions.
 * Keeps hot session lookups off Postgres (pg.Pool max=5) while falling back cleanly if Redis blips.
 */
export function redisAuthStorage(
  redis: Pick<Redis, 'get' | 'set' | 'del' | 'eval' | 'evalsha'>,
  logger?: Pick<Logger, 'warn'>,
): AuthSecondaryStorage {
  return {
    async get(key) {
      try {
        return await redis.get(`${PREFIX}${key}`)
      } catch (err) {
        logger?.warn(
          { reason: err instanceof Error ? err.message : 'unknown' },
          'auth_cache_get_failed',
        )
        return null
      }
    },
    async getAndDelete(key) {
      const fullKey = `${PREFIX}${key}`
      try {
        return await redis.evalsha(GET_AND_DELETE_SHA, 1, fullKey)
      } catch (err) {
        if (err instanceof Error && err.message.includes('NOSCRIPT')) {
          try {
            return await redis.eval(GET_AND_DELETE_LUA, 1, fullKey)
          } catch (retryErr) {
            logger?.warn(
              { reason: retryErr instanceof Error ? retryErr.message : 'unknown' },
              'auth_cache_get_del_failed',
            )
            return null
          }
        }
        logger?.warn(
          { reason: err instanceof Error ? err.message : 'unknown' },
          'auth_cache_get_del_failed',
        )
        return null
      }
    },
    async increment(key, ttl) {
      const fullKey = `${PREFIX}${key}`
      const safeTtl = Number.isFinite(ttl) && ttl > 0 ? Math.ceil(ttl) : 60
      const ttlSec = String(safeTtl)
      try {
        const res = await redis.evalsha(INCREMENT_SHA, 1, fullKey, ttlSec)
        return Number(res) || 1
      } catch (err) {
        if (err instanceof Error && err.message.includes('NOSCRIPT')) {
          try {
            const res = await redis.eval(INCREMENT_LUA, 1, fullKey, ttlSec)
            return Number(res) || 1
          } catch (retryErr) {
            logger?.warn(
              { reason: retryErr instanceof Error ? retryErr.message : 'unknown' },
              'auth_cache_incr_failed',
            )
            return 1
          }
        }
        logger?.warn(
          { reason: err instanceof Error ? err.message : 'unknown' },
          'auth_cache_incr_failed',
        )
        return 1
      }
    },
    async set(key, value, ttl) {
      try {
        const safeTtl =
          ttl !== undefined && Number.isFinite(ttl) && ttl > 0
            ? Math.ceil(ttl)
            : DEFAULT_TTL_SECONDS
        await redis.set(`${PREFIX}${key}`, value, 'EX', safeTtl)
      } catch (err) {
        logger?.warn(
          { reason: err instanceof Error ? err.message : 'unknown' },
          'auth_cache_set_failed',
        )
      }
    },
    async delete(key) {
      try {
        await redis.del(`${PREFIX}${key}`)
      } catch (err) {
        logger?.warn(
          { reason: err instanceof Error ? err.message : 'unknown' },
          'auth_cache_del_failed',
        )
      }
    },
  }
}

/**
 * Evicts every Better Auth cached session for `userId` in Redis and stamps a revocation watermark,
 * preventing zombie sessions after direct SQL deletion (`DELETE /api/account/data`).
 */
export async function revokeCachedUserSessions(
  redis: Pick<Redis, 'get' | 'set' | 'del'>,
  userId: string,
  logger?: Pick<Logger, 'warn'>,
): Promise<void> {
  const activeListKey = `${PREFIX}active-sessions-${userId}`
  const revokedBeforeKey = `${PREFIX}revoked-sessions-before-${userId}`
  try {
    const raw = await redis.get(activeListKey)
    const keysToDelete = [activeListKey]
    if (raw) {
      const entries = JSON.parse(raw) as Array<{ token?: string }>
      for (const entry of entries) {
        if (typeof entry.token === 'string' && entry.token.length > 0) {
          keysToDelete.push(`${PREFIX}${entry.token}`)
        }
      }
    }
    await redis.del(...keysToDelete)
    await redis.set(revokedBeforeKey, String(Date.now()), 'EX', DEFAULT_TTL_SECONDS)
  } catch (err) {
    logger?.warn(
      { reason: err instanceof Error ? err.message : 'unknown' },
      'auth_cache_revoke_user_failed',
    )
  }
}
