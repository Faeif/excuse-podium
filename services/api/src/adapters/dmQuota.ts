import { createHash } from 'node:crypto'
import type { Redis } from 'ioredis'
import {
  type DmQuotaCheckResult,
  type DmQuotaStore,
  LruDmQuotaStore,
  MAX_TURNS_PER_WHISPER,
  MAX_WHISPERS_PER_SCENE,
} from '../domain/liveTalk.ts'
import type { Logger } from '../lib/logger.ts'

const TTL_SECONDS = 4 * 60 * 60

/**
 * Atomic 1-RTT DM whisper quota in a single Redis Hash (`ep:dmquota:{key}`).
 * Hash fields are targetCharacterIds; values are turns used for that target.
 * HLEN == whispersUsed (distinct targets messaged in this scene).
 */
const CONSUME_DM_QUOTA_LUA = `
local key = KEYS[1]
local target = ARGV[1]
local maxWhispers = tonumber(ARGV[2])
local maxTurns = tonumber(ARGV[3])
local ttl = tonumber(ARGV[4])

local targetTurns = tonumber(redis.call('HGET', key, target) or '0')
local whispersUsed = tonumber(redis.call('HLEN', key) or '0')
local isNew = (targetTurns == 0)

if isNew and whispersUsed >= maxWhispers then
  return {0, 0, targetTurns}
end
if targetTurns >= maxTurns then
  local rem = maxWhispers - whispersUsed
  if rem < 0 then rem = 0 end
  return {0, rem, targetTurns}
end

local nextTurns = redis.call('HINCRBY', key, target, 1)
local nextUsed = isNew and (whispersUsed + 1) or whispersUsed
redis.call('EXPIRE', key, ttl)
local rem = maxWhispers - nextUsed
if rem < 0 then rem = 0 end
return {1, rem, nextTurns}
`

const CONSUME_DM_QUOTA_SHA = createHash('sha1').update(CONSUME_DM_QUOTA_LUA).digest('hex')

export function redisDmQuotaStore(
  redis: Pick<Redis, 'eval' | 'evalsha'>,
  opts?: {
    maxWhispers?: number
    maxTurnsPerWhisper?: number
    logger?: Pick<Logger, 'warn'>
  },
): DmQuotaStore {
  const maxWhispers = opts?.maxWhispers ?? MAX_WHISPERS_PER_SCENE
  const maxTurns = opts?.maxTurnsPerWhisper ?? MAX_TURNS_PER_WHISPER
  const fallback = new LruDmQuotaStore(2000, { maxWhispers, maxTurnsPerWhisper: maxTurns })

  return {
    async consume(key, targetCharacterId): Promise<DmQuotaCheckResult> {
      const redisKey = `ep:dmquota:${key}`
      const run = async (): Promise<[number, number, number]> => {
        try {
          return (await redis.evalsha(
            CONSUME_DM_QUOTA_SHA,
            1,
            redisKey,
            targetCharacterId,
            String(maxWhispers),
            String(maxTurns),
            String(TTL_SECONDS),
          )) as [number, number, number]
        } catch (err) {
          if (err instanceof Error && err.message.includes('NOSCRIPT')) {
            return (await redis.eval(
              CONSUME_DM_QUOTA_LUA,
              1,
              redisKey,
              targetCharacterId,
              String(maxWhispers),
              String(maxTurns),
              String(TTL_SECONDS),
            )) as [number, number, number]
          }
          throw err
        }
      }

      try {
        const [ok, rem, used] = await run()
        return {
          allowed: Number(ok) === 1,
          whispersRemaining: Math.max(0, Number(rem) || 0),
          turnsUsedForTarget: Math.max(0, Number(used) || 0),
        }
      } catch (err) {
        opts?.logger?.warn(
          { reason: err instanceof Error ? err.message : 'unknown' },
          'dm_quota_redis_failed',
        )
        return fallback.consume(key, targetCharacterId)
      }
    },
  }
}
