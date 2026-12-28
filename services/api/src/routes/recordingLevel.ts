import {
  RECORDING_LEVEL_HISTORY,
  RECORDING_LEVEL_INTERVAL_MS,
  RecordingLevelRequest,
  RoomCode,
} from '@ep/contracts'
import type { Hono } from 'hono'
import {
  enforceLimit,
  InMemoryRateLimiterStore,
  type RateLimiterStore,
} from '../adapters/distributedLimits.ts'
import type { RedisRoomStore } from '../adapters/pubsub.ts'
import { extractBearerToken, verifyPlayerToken } from '../domain/roomToken.ts'
import { AppError } from '../lib/errors.ts'

type Dependencies = {
  store: RedisRoomStore
  roomTokenSecret: string
  rateLimiter?: RateLimiterStore | undefined
}
const idempotencyKeyPattern = /^[a-zA-Z0-9._:-]{1,32}$/

export function registerRecordingLevelRoute<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  { store, roomTokenSecret, rateLimiter: providedLimiter }: Dependencies,
): void {
  const rateLimiter = providedLimiter ?? new InMemoryRateLimiterStore()

  app.post('/api/rooms/:code/recording-level', async (c) => {
    const code = RoomCode.safeParse(c.req.param('code').toUpperCase())
    if (!code.success) throw new AppError(404, 'ROOM_NOT_FOUND')
    const token = extractBearerToken(c.req.header('authorization'))
    const actor = token ? verifyPlayerToken(token, roomTokenSecret) : null
    if (!actor || actor.roomCode !== code.data) throw new AppError(401, 'INVALID_ROOM_TOKEN')
    if (actor.role !== 'defendant') throw new AppError(403, 'FORBIDDEN')
    await enforceLimit(rateLimiter, 'rec-level', `${code.data}:${actor.playerId}`, 240, 60_000)
    const key = c.req.header('x-idempotency-key')
    if (!key || !idempotencyKeyPattern.test(key)) throw new AppError(400, 'BAD_REQUEST')
    const sample = RecordingLevelRequest.safeParse(await c.req.json().catch(() => null))
    if (!sample.success) throw new AppError(400, 'BAD_REQUEST')

    const result = await store.publishRecordingLevel({
      roomCode: code.data,
      playerId: actor.playerId,
      seat: actor.seat,
      recordingId: sample.data.recordingId,
      level: sample.data.level,
      intervalMs: RECORDING_LEVEL_INTERVAL_MS,
      maxHistory: RECORDING_LEVEL_HISTORY,
    })
    if (result === 'revoked') throw new AppError(401, 'INVALID_ROOM_TOKEN')
    if (result === 'forbidden') throw new AppError(403, 'FORBIDDEN')
    if (result === 'not_found') throw new AppError(404, 'ROOM_NOT_FOUND')
    if (result === 'invalid_phase') throw new AppError(409, 'INVALID_PHASE')
    return c.body(null, 204)
  })
}
