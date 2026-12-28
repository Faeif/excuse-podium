import type { Redis } from 'ioredis'
import {
  InMemoryLiveMeterLeaseStore,
  LIVEKIT_METER_LEASE_TTL_SECONDS,
  type LiveMeterLeaseStore,
} from '../domain/liveTalk.ts'
import type { Logger } from '../lib/logger.ts'

/** Redis-backed metering lease for LiveKit voice sessions (1-RTT SET EX / EXISTS). */
export function redisLiveMeterLeases(
  redis: Pick<Redis, 'set' | 'exists'>,
  logger?: Pick<Logger, 'warn'>,
): LiveMeterLeaseStore {
  const fallback = new InMemoryLiveMeterLeaseStore()
  const keyFor = (roomCode: string, actorId: string) =>
    `ep:live:lease:${roomCode.toUpperCase()}:${actorId}`

  return {
    async grant(roomCode, actorId, ttlSec = LIVEKIT_METER_LEASE_TTL_SECONDS) {
      const ttl = Math.max(5, Math.floor(ttlSec))
      try {
        await redis.set(keyFor(roomCode, actorId), '1', 'EX', ttl)
      } catch (error) {
        logger?.warn(
          { roomCode, reason: error instanceof Error ? error.message : 'unknown' },
          'live_meter_lease_grant_failed',
        )
        fallback.grant(roomCode, actorId, ttl)
      }
    },
    async isActive(roomCode, actorId) {
      try {
        return (await redis.exists(keyFor(roomCode, actorId))) === 1
      } catch (error) {
        logger?.warn(
          { roomCode, reason: error instanceof Error ? error.message : 'unknown' },
          'live_meter_lease_check_failed',
        )
        return fallback.isActive(roomCode, actorId)
      }
    },
  }
}
