import {
  RECORDING_LEVEL_HISTORY,
  RECORDING_LEVEL_INTERVAL_MS,
  RecordingLevelRequest,
  RoomCode,
} from '@ep/contracts'
import type { Hono } from 'hono'
import type { RedisRoomStore } from '../adapters/pubsub.ts'
import { extractBearerToken, verifyPlayerToken } from '../domain/roomToken.ts'
import { AppError } from '../lib/errors.ts'

type Dependencies = { store: RedisRoomStore; roomTokenSecret: string }
const idempotencyKeyPattern = /^[a-zA-Z0-9._:-]{1,32}$/

export function registerRecordingLevelRoute<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  { store, roomTokenSecret }: Dependencies,
): void {
  app.post('/api/rooms/:code/recording-level', async (c) => {
    const code = RoomCode.safeParse(c.req.param('code').toUpperCase())
    if (!code.success) throw new AppError(404, 'ROOM_NOT_FOUND')
    const token = extractBearerToken(c.req.header('authorization'))
    const actor = token ? verifyPlayerToken(token, roomTokenSecret) : null
    if (!actor || actor.roomCode !== code.data) throw new AppError(401, 'INVALID_ROOM_TOKEN')
    if (actor.role !== 'defendant') throw new AppError(403, 'FORBIDDEN')
    const key = c.req.header('x-idempotency-key')
    if (!key || !idempotencyKeyPattern.test(key)) throw new AppError(400, 'BAD_REQUEST')
    const sample = RecordingLevelRequest.safeParse(await c.req.json().catch(() => null))
    if (!sample.success) throw new AppError(400, 'BAD_REQUEST')
    const snapshot = await store.getSnapshot(code.data)
    if (!snapshot) throw new AppError(404, 'ROOM_NOT_FOUND')
    const window = snapshot.recordingWindow
    const seat = snapshot.recordingSeats.find((item) => item.seat === actor.seat)
    if (
      snapshot.phase !== 'SHOWTIME' ||
      window?.id !== sample.data.recordingId ||
      window.stage !== 'capturing' ||
      seat?.status !== 'recording'
    ) {
      throw new AppError(409, 'INVALID_PHASE')
    }
    const now = Date.now()
    if (seat.levelAt !== undefined && now - seat.levelAt < RECORDING_LEVEL_INTERVAL_MS) {
      return c.body(null, 204)
    }
    const levels = [...(seat.levels ?? []), sample.data.level].slice(-RECORDING_LEVEL_HISTORY)
    const seq = snapshot.seq + 1
    const next = {
      ...snapshot,
      seq,
      serverNow: now,
      recordingSeats: snapshot.recordingSeats.map((item) =>
        item.seat === seat.seat ? { ...item, levels, levelAt: now } : item,
      ),
    }
    const result = await store.commitTransition(
      snapshot.seq,
      next,
      {
        type: 'recording.level',
        roomCode: code.data,
        recordingId: window.id,
        seat: seat.seat,
        levels,
        seq,
        serverNow: now,
      },
      snapshot.phaseEndsAt,
      `recording-level:${window.id}:${actor.playerId}:${key}`,
      undefined,
      { phase: 'SHOWTIME', playerId: actor.playerId, seat: actor.seat },
    )
    if (result.status === 'forbidden') throw new AppError(401, 'INVALID_ROOM_TOKEN')
    if (result.status === 'not_found') throw new AppError(404, 'ROOM_NOT_FOUND')
    if (result.status === 'deadline_expired') throw new AppError(409, 'INVALID_PHASE')
    return c.body(null, 204)
  })
}
