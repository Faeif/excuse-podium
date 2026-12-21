import { AssetId, RoomCode, RoomSnapshot, SSEEvent } from '@ep/contracts'
import type { Redis } from 'ioredis'
import type { Logger } from '../lib/logger.ts'

export const DEADLINES_ZSET_KEY = 'room:deadlines'
const BASE_ROOM_TTL_SECONDS = 3 * 60 * 60
const ROOM_CHANNEL_RE = /^ep:room:([ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}):events$/

export const roomStateKey = (code: string) => `ep:room:${code}:state`
export const roomEventsChannel = (code: string) => `ep:room:${code}:events`
export const roomSeqKey = (code: string) => `ep:room:${code}:seq`
export const roomKickedKey = (code: string) => `ep:room:${code}:kicked`
export const roomIdemKey = (code: string, key: string) => `ep:room:${code}:idem:${key}`

/**
 * Atomic 1-RTT state commit with:
 * - Idempotency check & claim INSIDE the commit (zero poisoning on 404/409/Redis error)
 * - Strict seq CAS against `state.seq == expectedSeq`
 * - Single monotonic `seq` authority via `ep:room:{code}:seq` (never duplicates/regresses after
 *   `reaction.burst` or `worker/consumer.py` `turn.scored` INCRs!)
 * - Deadline ZSET update + Pub/Sub fan-out
 *
 * Returns:
 *   > 0  : committed monotonic seq
 *     0  : CAS seq conflict
 *    -1  : room not found
 *    -2  : deduplicated via idempotency key
 */
const CREATE_ROOM_LUA = `
local stateKey = KEYS[1]
local seqKey = KEYS[2]
local stateJson = ARGV[1]
local seq = ARGV[2]
local ttlSec = tonumber(ARGV[3])

local ok = redis.call('SET', stateKey, stateJson, 'EX', ttlSec, 'NX')
if not ok then
  return 0
end
redis.call('SET', seqKey, seq, 'EX', ttlSec)
return 1
`

const COMMIT_TRANSITION_LUA = `
local stateKey = KEYS[1]
local zsetKey = KEYS[2]
local channel = KEYS[3]
local seqKey = KEYS[4]
local idemKey = KEYS[5]
local expectedSeq = tonumber(ARGV[1])
local nextJson = ARGV[2]
local eventJson = ARGV[3]
local ttlSec = tonumber(ARGV[4])
local roomCode = ARGV[5]
local deadlineMs = ARGV[6]
local hasIdem = ARGV[7] == '1'

if hasIdem and redis.call('EXISTS', idemKey) == 1 then
  return -2
end

local currentRaw = redis.call('GET', stateKey)
if not currentRaw then
  return -1
end
local ok, current = pcall(cjson.decode, currentRaw)
if not ok or type(current) ~= 'table' or tonumber(current['seq']) ~= expectedSeq then
  return 0
end

local incremented = redis.call('INCR', seqKey)
local nextSeq = incremented
if nextSeq <= expectedSeq then
  nextSeq = expectedSeq + 1
  redis.call('SET', seqKey, tostring(nextSeq))
end
redis.call('EXPIRE', seqKey, ttlSec)

-- Patch top-level seq sentinel without cjson.encode (which turns empty JSON arrays [] into {})
local finalNextJson, n1 = string.gsub(nextJson, '"seq":%-999999', '"seq":' .. tostring(nextSeq), 1)
local finalEventJson, n2 = string.gsub(eventJson, '"seq":%-999999', '"seq":' .. tostring(nextSeq), 1)
if n1 ~= 1 or n2 ~= 1 then
  return 0
end

redis.call('SET', stateKey, finalNextJson, 'EX', ttlSec)
if deadlineMs ~= '' then
  redis.call('ZADD', zsetKey, tonumber(deadlineMs), roomCode)
else
  redis.call('ZREM', zsetKey, roomCode)
end
if hasIdem then
  redis.call('SET', idemKey, '1', 'EX', 60)
end
redis.call('PUBLISH', channel, finalEventJson)
return nextSeq
`

function ttlWithJitter(baseSeconds = BASE_ROOM_TTL_SECONDS): number {
  const jitter = Math.round(baseSeconds * 0.1 * (Math.random() * 2 - 1))
  return baseSeconds + jitter
}

export function formatSseFrame(event: SSEEvent): string {
  return `id: ${event.seq}\nevent: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`
}

export type SseSubscriber = {
  write: (event: SSEEvent, frame: string) => boolean
  close: () => void
  playerId?: string
}

type BurstBucket = {
  roomCode: string
  stickerId: string
  count: number
  poleDelta: number
  timer: ReturnType<typeof setTimeout>
}

export class RoomPubSubHub {
  private readonly rooms = new Map<string, Set<SseSubscriber>>()
  private readonly roomLocks = new Map<string, Promise<void>>()
  private readonly bursts = new Map<string, BurstBucket>()
  private readonly publisher: Redis
  private readonly subscriber: Redis
  private readonly logger?: Logger
  private readonly burstWindowMs: number
  private closed = false

  constructor(publisher: Redis, subscriber: Redis, logger?: Logger, burstWindowMs = 300) {
    this.publisher = publisher
    this.subscriber = subscriber
    this.logger = logger
    this.burstWindowMs = burstWindowMs
    this.subscriber.on('message', (channel, payload) => this.handleMessage(channel, payload))
  }

  private enqueueRoomOp(roomCode: string, fn: () => Promise<void>): Promise<void> {
    const prev = this.roomLocks.get(roomCode) ?? Promise.resolve()
    const next = prev.catch(() => undefined).then(fn)
    const tracked = next.finally(() => {
      if (this.roomLocks.get(roomCode) === tracked) {
        this.roomLocks.delete(roomCode)
      }
    })
    this.roomLocks.set(roomCode, tracked)
    return next
  }

  private handleMessage(channel: string, payload: string): void {
    const match = ROOM_CHANNEL_RE.exec(channel)
    if (!match?.[1]) return
    const code = match[1]
    const listeners = this.rooms.get(code)
    if (!listeners || listeners.size === 0) return

    let parsedJson: unknown
    try {
      parsedJson = JSON.parse(payload)
    } catch {
      this.logger?.warn({ roomCode: code }, 'dropped non-json redis pubsub message')
      return
    }
    const parsed = SSEEvent.safeParse(parsedJson)
    if (!parsed.success) {
      this.logger?.warn({ roomCode: code }, 'dropped invalid sse event from redis pubsub')
      return
    }

    const event = parsed.data
    const frame = formatSseFrame(event)
    const kickedPlayerId =
      event.type === 'player.left' && event.reason === 'kicked' ? event.playerId : null

    for (const sub of [...listeners]) {
      if (kickedPlayerId && sub.playerId === kickedPlayerId) {
        sub.close()
        void this.unsubscribe(code, sub)
        continue
      }
      let ok = false
      try {
        ok = sub.write(event, frame)
      } catch {
        ok = false
      }
      if (!ok) {
        void this.unsubscribe(code, sub)
      }
    }
  }

  async subscribe(roomCode: string, sub: SseSubscriber): Promise<void> {
    if (this.closed) throw new Error('pubsub hub is closed')
    await this.enqueueRoomOp(roomCode, async () => {
      if (this.closed) throw new Error('pubsub hub is closed')
      let listeners = this.rooms.get(roomCode)
      if (!listeners) {
        await this.subscriber.subscribe(roomEventsChannel(roomCode))
        listeners = new Set()
        this.rooms.set(roomCode, listeners)
      }
      listeners.add(sub)
    })
  }

  async unsubscribe(roomCode: string, sub: SseSubscriber): Promise<void> {
    await this.enqueueRoomOp(roomCode, async () => {
      const listeners = this.rooms.get(roomCode)
      if (!listeners) return
      listeners.delete(sub)
      if (listeners.size === 0) {
        this.rooms.delete(roomCode)
        if (!this.closed) {
          await this.subscriber.unsubscribe(roomEventsChannel(roomCode)).catch(() => undefined)
        }
      }
    })
  }

  async publish(event: SSEEvent): Promise<void> {
    const valid = SSEEvent.parse(event)
    await this.publisher.publish(roomEventsChannel(valid.roomCode), JSON.stringify(valid))
  }

  enqueueReaction(roomCode: string, stickerId: string, poleDelta = 0): void {
    if (this.closed) return
    if (!RoomCode.safeParse(roomCode).success || !AssetId.safeParse(stickerId).success) return

    const key = `${roomCode}:${stickerId}`
    const existing = this.bursts.get(key)
    if (existing) {
      existing.count = Math.min(50, existing.count + 1)
      existing.poleDelta = Math.max(-50, Math.min(50, existing.poleDelta + poleDelta))
      return
    }
    const bucket: BurstBucket = {
      roomCode,
      stickerId,
      count: 1,
      poleDelta: Math.max(-50, Math.min(50, poleDelta)),
      timer: setTimeout(() => void this.flushBurst(key), this.burstWindowMs),
    }
    this.bursts.set(key, bucket)
  }

  private async flushBurst(key: string): Promise<void> {
    const bucket = this.bursts.get(key)
    if (!bucket) return
    this.bursts.delete(key)
    if (this.closed) return
    try {
      const seqKey = roomSeqKey(bucket.roomCode)
      const seq = await this.publisher.incr(seqKey)
      await this.publisher.expire(seqKey, ttlWithJitter())
      const event: SSEEvent = {
        type: 'reaction.burst',
        roomCode: bucket.roomCode,
        seq,
        serverNow: Date.now(),
        stickerId: bucket.stickerId,
        count: bucket.count,
        poleDelta: bucket.poleDelta,
      }
      await this.publish(event)
    } catch (err) {
      this.logger?.warn({ err, roomCode: bucket.roomCode }, 'failed to publish reaction burst')
    }
  }

  activeRoomCount(): number {
    return this.rooms.size
  }

  async close(): Promise<void> {
    this.closed = true
    for (const bucket of this.bursts.values()) {
      clearTimeout(bucket.timer)
    }
    this.bursts.clear()
    for (const listeners of this.rooms.values()) {
      for (const sub of [...listeners]) {
        try {
          sub.close()
        } catch {
          // Ignore already-closed stream
        }
      }
    }
    this.rooms.clear()
    await this.subscriber.quit().catch(() => undefined)
  }
}

export type CommitTransitionResult =
  | { status: 'ok'; snapshot: RoomSnapshot; event: SSEEvent }
  | { status: 'conflict' | 'not_found' | 'deduplicated' }

export class RedisRoomStore {
  private readonly redis: Redis
  private readonly logger?: Logger

  constructor(redis: Redis, logger?: Logger) {
    this.redis = redis
    this.logger = logger
  }

  async createRoom(snapshot: RoomSnapshot): Promise<boolean> {
    const valid = RoomSnapshot.parse(snapshot)
    const rawRes = await this.redis.eval(
      CREATE_ROOM_LUA,
      2,
      roomStateKey(valid.code),
      roomSeqKey(valid.code),
      JSON.stringify(valid),
      String(valid.seq),
      String(ttlWithJitter()),
    )
    return Number(rawRes) === 1
  }

  async getSnapshot(code: string): Promise<RoomSnapshot | null> {
    const raw = await this.redis.get(roomStateKey(code))
    if (!raw) return null
    try {
      const parsed = RoomSnapshot.safeParse(JSON.parse(raw))
      if (!parsed.success) {
        this.logger?.warn({ roomCode: code }, 'corrupt room snapshot in redis')
        return null
      }
      return parsed.data
    } catch {
      this.logger?.warn({ roomCode: code }, 'non-json room snapshot in redis')
      return null
    }
  }

  async commitTransition(
    expectedSeq: number,
    next: RoomSnapshot,
    event: SSEEvent,
    deadlineMs: number | null,
    idempotencyScopeKey?: string | null,
  ): Promise<CommitTransitionResult> {
    const validNext = RoomSnapshot.parse(next)
    const validEvent = SSEEvent.parse(event)
    const idemRedisKey = idempotencyScopeKey
      ? roomIdemKey(validNext.code, idempotencyScopeKey)
      : '__unused__'
    const nextWithSentinel = JSON.stringify({ ...validNext, seq: -999999 })
    const eventWithSentinel = JSON.stringify({ ...validEvent, seq: -999999 })
    const rawRes = await this.redis.eval(
      COMMIT_TRANSITION_LUA,
      5,
      roomStateKey(validNext.code),
      DEADLINES_ZSET_KEY,
      roomEventsChannel(validNext.code),
      roomSeqKey(validNext.code),
      idemRedisKey,
      String(expectedSeq),
      nextWithSentinel,
      eventWithSentinel,
      String(ttlWithJitter()),
      validNext.code,
      deadlineMs === null ? '' : String(deadlineMs),
      idempotencyScopeKey ? '1' : '0',
    )
    const res = Number(rawRes)
    if (res > 0) {
      return {
        status: 'ok',
        snapshot: { ...validNext, seq: res },
        event: { ...validEvent, seq: res },
      }
    }
    if (res === -2) return { status: 'deduplicated' }
    if (res === -1) return { status: 'not_found' }
    return { status: 'conflict' }
  }

  async isPlayerKicked(code: string, playerId: string): Promise<boolean> {
    return (await this.redis.sismember(roomKickedKey(code), playerId)) === 1
  }
}
