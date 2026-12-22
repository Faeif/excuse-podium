import {
  PredictRequest,
  PredictResponse,
  REACTION_STICKER_CONFIG,
  ReactionRequest,
  ReactionResponse,
  RoomCode,
  VoteRequest,
  VoteResponse,
  VoteStatusResponse,
} from '@ep/contracts'
import type { Hono } from 'hono'
import type { RedisRoomStore, RoomPubSubHub } from '../adapters/pubsub.ts'
import { extractBearerToken, verifyPlayerToken } from '../domain/roomToken.ts'
import { SlidingWindowLimiter } from '../domain/voice.ts'
import { AppError } from '../lib/errors.ts'
import type { HostSession } from './sse.ts'

export type VoteRouteDeps = {
  store: RedisRoomStore
  hub: RoomPubSubHub
  roomTokenSecret: string
  getHostSession: (req: Request) => Promise<HostSession | null>
  reactShedThreshold?: number
}

function parseRoomCode(raw: string): string {
  const parsed = RoomCode.safeParse(raw.toUpperCase())
  if (!parsed.success) throw new AppError(404, 'ROOM_NOT_FOUND')
  return parsed.data
}

function requireJuryClaims(
  roomCode: string,
  authHeader: string | undefined,
  roomTokenSecret: string,
) {
  const token = extractBearerToken(authHeader)
  const claims = token ? verifyPlayerToken(token, roomTokenSecret) : null
  if (!claims || claims.roomCode !== roomCode) {
    throw new AppError(401, 'INVALID_ROOM_TOKEN')
  }
  if (claims.role !== 'jury') {
    throw new AppError(403, 'FORBIDDEN')
  }
  return claims
}

async function readJsonBody(req: Request): Promise<unknown> {
  try {
    return await req.json()
  } catch {
    throw new AppError(400, 'BAD_REQUEST')
  }
}

export function registerVoteRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  deps: VoteRouteDeps,
): void {
  const predictLimiter = new SlidingWindowLimiter(10, 60_000)
  const voteLimiter = new SlidingWindowLimiter(30, 60_000)
  const reactLimiter = new SlidingWindowLimiter(12, 3_000)
  const statusLimiter = new SlidingWindowLimiter(40, 60_000)

  app.post('/api/rooms/:code/predict', async (c) => {
    const roomCode = parseRoomCode(c.req.param('code'))
    const claims = requireJuryClaims(roomCode, c.req.header('authorization'), deps.roomTokenSecret)
    if (!predictLimiter.allow(`${roomCode}:${claims.playerId}`)) {
      throw new AppError(429, 'RATE_LIMITED')
    }
    const parsed = PredictRequest.safeParse(await readJsonBody(c.req.raw))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    const snapshot = await deps.store.getSnapshot(roomCode)
    if (!snapshot) throw new AppError(404, 'ROOM_NOT_FOUND')

    const result = await deps.store.submitPrediction({
      roomCode,
      playerId: claims.playerId,
      actorSeat: claims.seat,
      targetSeat: parsed.data.targetSeat,
      round: snapshot.sabotageRound,
    })
    if (result.status === 'not_found') throw new AppError(404, 'ROOM_NOT_FOUND')
    if (result.status === 'revoked') throw new AppError(401, 'INVALID_ROOM_TOKEN')
    if (result.status === 'forbidden') throw new AppError(403, 'FORBIDDEN')
    if (result.status === 'invalid_phase') throw new AppError(409, 'INVALID_PHASE')
    if (result.status === 'bad_request') throw new AppError(400, 'BAD_REQUEST')
    if (result.status === 'already_voted') throw new AppError(409, 'ALREADY_VOTED')
    if (
      result.status !== 'ok' ||
      result.targetSeat === undefined ||
      result.predictionCount === undefined
    ) {
      throw new AppError(500, 'INTERNAL_ERROR')
    }
    return c.json(
      PredictResponse.parse({
        targetSeat: result.targetSeat,
        predictionCount: result.predictionCount,
      }),
    )
  })

  app.post('/api/rooms/:code/vote', async (c) => {
    const roomCode = parseRoomCode(c.req.param('code'))
    const claims = requireJuryClaims(roomCode, c.req.header('authorization'), deps.roomTokenSecret)
    if (!voteLimiter.allow(`${roomCode}:${claims.playerId}`)) {
      throw new AppError(429, 'RATE_LIMITED')
    }
    const parsed = VoteRequest.safeParse(await readJsonBody(c.req.raw))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    const snapshot = await deps.store.getSnapshot(roomCode)
    if (!snapshot) throw new AppError(404, 'ROOM_NOT_FOUND')
    if (snapshot.phase !== 'SHOWTIME' && snapshot.phase !== 'RUNOFF') {
      throw new AppError(409, 'INVALID_PHASE')
    }

    const result = await deps.store.submitVote({
      roomCode,
      playerId: claims.playerId,
      actorSeat: claims.seat,
      seat: parsed.data.seat,
      choice: parsed.data.choice,
      phase: snapshot.phase,
      round: snapshot.sabotageRound,
    })
    if (result.status === 'not_found') throw new AppError(404, 'ROOM_NOT_FOUND')
    if (result.status === 'revoked') throw new AppError(401, 'INVALID_ROOM_TOKEN')
    if (result.status === 'forbidden') throw new AppError(403, 'FORBIDDEN')
    if (result.status === 'invalid_phase') throw new AppError(409, 'INVALID_PHASE')
    if (result.status === 'bad_request') throw new AppError(400, 'BAD_REQUEST')
    if (result.status === 'already_voted') throw new AppError(409, 'ALREADY_VOTED')
    if (
      result.status !== 'ok' ||
      !result.phase ||
      result.capCount === undefined ||
      result.savedCount === undefined
    ) {
      throw new AppError(500, 'INTERNAL_ERROR')
    }
    return c.json(
      VoteResponse.parse({
        seat: parsed.data.seat,
        phase: result.phase,
        capCount: result.capCount,
        savedCount: result.savedCount,
        myVote: parsed.data.choice,
      }),
    )
  })

  app.post('/api/rooms/:code/react', async (c) => {
    if (
      deps.reactShedThreshold !== undefined &&
      deps.hub.activeSubscriberCount() >= deps.reactShedThreshold
    ) {
      c.header('Retry-After', '2')
      return c.json({ error: 'LOAD_SHEDDED' }, 503)
    }
    const roomCode = parseRoomCode(c.req.param('code'))
    const claims = requireJuryClaims(roomCode, c.req.header('authorization'), deps.roomTokenSecret)
    const parsed = ReactionRequest.safeParse(await readJsonBody(c.req.raw))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    const limiterKey = `${roomCode}:${claims.playerId}`
    for (let i = 0; i < parsed.data.count; i++) {
      if (!reactLimiter.allow(limiterKey)) {
        throw new AppError(429, 'RATE_LIMITED')
      }
    }
    if (await deps.store.isPlayerKicked(roomCode, claims.playerId)) {
      throw new AppError(401, 'INVALID_ROOM_TOKEN')
    }
    const snapshot = await deps.store.getSnapshot(roomCode)
    if (!snapshot) throw new AppError(404, 'ROOM_NOT_FOUND')
    if (
      snapshot.phase !== 'SHOWTIME' ||
      snapshot.recordingWindow != null ||
      snapshot.phaseEndsAt === null ||
      snapshot.phaseEndsAt <= Date.now()
    ) {
      throw new AppError(409, 'INVALID_PHASE')
    }
    const actor = snapshot.players.find((p) => p.id === claims.playerId)
    if (!actor?.connected || actor.role !== 'jury' || actor.seat !== claims.seat) {
      throw new AppError(403, 'FORBIDDEN')
    }

    const config = REACTION_STICKER_CONFIG[parsed.data.stickerId]
    const totalPoleDelta = Math.max(-50, Math.min(50, config.poleDelta * parsed.data.count))
    for (let i = 0; i < parsed.data.count; i++) {
      deps.hub.enqueueReaction(roomCode, parsed.data.stickerId, config.poleDelta)
    }
    return c.json(
      ReactionResponse.parse({
        accepted: parsed.data.count,
        stickerId: parsed.data.stickerId,
        poleDelta: totalPoleDelta,
      }),
    )
  })

  app.get('/api/rooms/:code/votes', async (c) => {
    const roomCode = parseRoomCode(c.req.param('code'))
    const authHeader = c.req.header('authorization')
    let viewerPlayerId: string | null = null
    let limiterKey: string

    if (authHeader) {
      const token = extractBearerToken(authHeader)
      const claims = token ? verifyPlayerToken(token, deps.roomTokenSecret) : null
      if (!claims || claims.roomCode !== roomCode) {
        throw new AppError(401, 'INVALID_ROOM_TOKEN')
      }
      if (await deps.store.isPlayerKicked(roomCode, claims.playerId)) {
        throw new AppError(401, 'INVALID_ROOM_TOKEN')
      }
      viewerPlayerId = claims.playerId
      limiterKey = claims.playerId
    } else {
      const host = await deps.getHostSession(c.req.raw)
      if (!host) throw new AppError(401, 'INVALID_ROOM_TOKEN')
      const snapshot = await deps.store.getSnapshot(roomCode)
      if (!snapshot) throw new AppError(404, 'ROOM_NOT_FOUND')
      if (!snapshot.players.some((p) => p.role === 'host' && p.id === host.userId)) {
        throw new AppError(403, 'FORBIDDEN')
      }
      limiterKey = `host:${host.userId}`
    }

    if (!statusLimiter.allow(`${roomCode}:${limiterKey}`)) {
      throw new AppError(429, 'RATE_LIMITED')
    }
    const status = await deps.store.getVoteStatus(roomCode, viewerPlayerId)
    if (!status) throw new AppError(404, 'ROOM_NOT_FOUND')
    return c.json(VoteStatusResponse.parse(status))
  })
}
