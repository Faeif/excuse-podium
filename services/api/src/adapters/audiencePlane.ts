import type { Redis } from 'ioredis'

const AUDIENCE_TTL_SECONDS = 3 * 60 * 60

const hllKey = (roomCode: string) => `ep:room:${roomCode}:audience:hll`
const tallyKey = (roomCode: string, round: number, seat: number) =>
  `ep:room:${roomCode}:audience:tally:${round}:${seat}`

export type AudienceRedisClient = Pick<
  Redis,
  'pfadd' | 'pfcount' | 'hincrby' | 'hgetall' | 'expire'
>

/**
 * Mega-Room Audience Plane (supports 5,000+ passive/voting viewers per room):
 * - Tracks unique audience members via Redis HyperLogLog (fixed ~12 KB RAM per room).
 * - Aggregates votes via Hashes without bloating or CAS-contending on `ep:room:{code}:state`.
 */
export class MegaRoomAudiencePlane {
  constructor(private readonly redis: AudienceRedisClient) {}

  async trackViewer(roomCode: string, viewerFingerprint: string): Promise<number> {
    const key = hllKey(roomCode)
    await this.redis.pfadd(key, viewerFingerprint)
    await this.redis.expire(key, AUDIENCE_TTL_SECONDS)
    return this.redis.pfcount(key)
  }

  async approxViewerCount(roomCode: string): Promise<number> {
    return this.redis.pfcount(hllKey(roomCode))
  }

  async recordAudienceVote(
    roomCode: string,
    round: number,
    seat: number,
    choice: 'saved' | 'cap',
  ): Promise<{ saved: number; cap: number }> {
    const key = tallyKey(roomCode, round, seat)
    await this.redis.hincrby(key, choice, 1)
    await this.redis.expire(key, AUDIENCE_TTL_SECONDS)
    const raw = await this.redis.hgetall(key)
    return {
      saved: Number(raw.saved ?? 0),
      cap: Number(raw.cap ?? 0),
    }
  }
}
