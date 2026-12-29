import { type OpenRoom, RoomSnapshot } from '@ep/contracts'
import type { Redis } from 'ioredis'
import { byReadiness, openRoomOf } from '../domain/roomPeople.ts'
import { roomStateKey } from './pubsub.ts'
import { runLuaScript } from './redisLua.ts'

const OPEN_ROOMS_KEY = 'ep:rooms:open'
const ROOMS_READ = 100
const ROOMS_SHOWN = 30
/** Every page says "still here" each 25 seconds; missing two of them counts as gone. */
const PRESENCE_SECONDS = 70

const presenceZsetKey = (code: string) => `ep:room:{${code}}:presence`
const presenceCheckGateKey = (code: string) => `ep:room:{${code}}:presence-chk`
const streamKey = (streamId: string) => `ep:stream:${streamId}`

/**
 * Single-RTT atomic heartbeat script (same `{code}` hash tag across KEYS[1..2] for Redis Cluster safety):
 * - Refreshes the room's presence ZSET for caller IDs (1 ZSET per room instead of N separate keys)
 * - Debounces missing-player scans to at most once per gate window per room (eliminates O(N^2) MGET storms)
 */
const HEARTBEAT_LUA = `
local presenceKey = KEYS[1]
local checkGateKey = KEYS[2]
local nowMs = tonumber(ARGV[1])
local presenceMs = tonumber(ARGV[2])
local presenceTtlSec = tonumber(ARGV[3])
local checkGateMs = tonumber(ARGV[4])
local actorCount = tonumber(ARGV[5])

local idx = 6
for i = 1, actorCount do
  redis.call('ZADD', presenceKey, nowMs, ARGV[idx])
  idx = idx + 1
end
redis.call('ZREMRANGEBYSCORE', presenceKey, '-inf', nowMs - presenceMs)
redis.call('EXPIRE', presenceKey, presenceTtlSec)

local connectedCount = tonumber(ARGV[idx]) or 0
idx = idx + 1
if connectedCount == 0 then
  return {}
end

if not redis.call('SET', checkGateKey, '1', 'NX', 'PX', checkGateMs) then
  return {}
end

local missing = {}
local cutoff = nowMs - presenceMs
for i = 1, connectedCount do
  local pid = ARGV[idx]
  idx = idx + 1
  local score = redis.call('ZSCORE', presenceKey, pid)
  if not score or tonumber(score) < cutoff then
    table.insert(missing, pid)
  end
end
return missing
`

/** Which rooms strangers may enter, and who is still connected to a room. */
export class OpenRoomIndex {
  readonly presenceSeconds: number
  private readonly redis: Redis

  constructor(redis: Redis, presenceSeconds = PRESENCE_SECONDS) {
    this.redis = redis
    this.presenceSeconds = presenceSeconds
  }

  async setListed(code: string, isListed: boolean): Promise<void> {
    if (isListed) await this.redis.zadd(OPEN_ROOMS_KEY, Date.now(), code)
    else await this.redis.zrem(OPEN_ROOMS_KEY, code)
  }

  /** Only refreshes rooms already on the list. */
  async keepListed(code: string): Promise<void> {
    await this.redis.zadd(OPEN_ROOMS_KEY, 'XX', Date.now(), code)
  }

  async list(): Promise<OpenRoom[]> {
    const oldest = Date.now() - this.presenceSeconds * 1000
    await this.redis.zremrangebyscore(OPEN_ROOMS_KEY, '-inf', oldest)
    const codes = await this.redis.zrevrange(OPEN_ROOMS_KEY, 0, ROOMS_READ - 1)
    if (codes.length === 0) return []
    const states = await this.redis.mget(codes.map(roomStateKey))
    return states
      .flatMap((state) => {
        const room = state ? RoomSnapshot.safeParse(JSON.parse(state)) : null
        const open = room?.success ? openRoomOf(room.data) : null
        return open ? [open] : []
      })
      .sort(byReadiness)
      .slice(0, ROOMS_SHOWN)
  }

  async sayHere(code: string, playerId: string): Promise<void> {
    const now = Date.now()
    const key = presenceZsetKey(code)
    await this.redis
      .pipeline()
      .zadd(key, now, playerId)
      .expire(key, Math.max(this.presenceSeconds * 3, 60))
      .exec()
  }

  async whoIsMissing(code: string, playerIds: string[]): Promise<string[]> {
    if (playerIds.length === 0) return []
    const cutoff = Date.now() - this.presenceSeconds * 1000
    const key = presenceZsetKey(code)
    const pipe = this.redis.pipeline()
    for (const id of playerIds) {
      pipe.zscore(key, id)
    }
    const results = (await pipe.exec()) ?? []
    return playerIds.filter((_, i) => {
      const score = results[i]?.[1]
      return score === null || score === undefined || Number(score) < cutoff
    })
  }

  /**
   * Consolidated heartbeat for `/api/rooms/:code/here`:
   * refreshes stream lease + room presence ZSET + debounced missing-player scan.
   */
  async recordHeartbeat(input: {
    code: string
    streamId: string
    actorIds: readonly string[]
    connectedIds: readonly string[]
    isHost: boolean
    isOnline: boolean
  }): Promise<string[]> {
    const now = Date.now()
    const presenceMs = this.presenceSeconds * 1000
    const presenceTtlSec = Math.max(this.presenceSeconds * 3, 60)
    const checkGateMs = Math.min(20_000, Math.max(250, Math.floor(presenceMs / 2)))

    const streamTask = this.keepStream(input.streamId)
    const listedTask = input.isOnline && input.isHost ? this.keepListed(input.code) : null
    const presenceTask = input.isOnline
      ? runLuaScript(
          this.redis,
          HEARTBEAT_LUA,
          2,
          presenceZsetKey(input.code),
          presenceCheckGateKey(input.code),
          now,
          presenceMs,
          presenceTtlSec,
          checkGateMs,
          input.actorIds.length,
          ...input.actorIds,
          input.connectedIds.length,
          ...input.connectedIds,
        )
      : Promise.resolve([])

    const [, , missing] = await Promise.all([streamTask, listedTask, presenceTask])
    return Array.isArray(missing) ? missing.map(String) : []
  }

  async keepStream(streamId: string): Promise<void> {
    await this.redis.set(streamKey(streamId), '1', 'EX', this.presenceSeconds)
  }

  async isStreamRead(streamId: string): Promise<boolean> {
    return (await this.redis.exists(streamKey(streamId))) === 1
  }
}
