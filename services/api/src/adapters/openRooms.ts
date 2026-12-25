import { type OpenRoom, RoomSnapshot } from '@ep/contracts'
import type { Redis } from 'ioredis'
import { byReadiness, openRoomOf } from '../domain/roomPeople.ts'
import { roomStateKey } from './pubsub.ts'

const OPEN_ROOMS_KEY = 'ep:rooms:open'
const ROOMS_READ = 100
const ROOMS_SHOWN = 30
/** Every page says "still here" each 15 seconds; missing two of them counts as gone. */
const PRESENCE_SECONDS = 40

const presenceKey = (code: string, playerId: string) => `ep:room:${code}:here:${playerId}`
const streamKey = (streamId: string) => `ep:stream:${streamId}`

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
    await this.redis.set(presenceKey(code, playerId), '1', 'EX', this.presenceSeconds)
  }

  async whoIsMissing(code: string, playerIds: string[]): Promise<string[]> {
    if (playerIds.length === 0) return []
    const here = await this.redis.mget(playerIds.map((id) => presenceKey(code, id)))
    return playerIds.filter((_, i) => here[i] === null)
  }

  async keepStream(streamId: string): Promise<void> {
    await this.redis.set(streamKey(streamId), '1', 'EX', this.presenceSeconds)
  }

  async isStreamRead(streamId: string): Promise<boolean> {
    return (await this.redis.exists(streamKey(streamId))) === 1
  }
}
