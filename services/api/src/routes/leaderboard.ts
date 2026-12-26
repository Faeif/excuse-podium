import { classifyRoundEnding, LeaderboardResponse, RoomCode } from '@ep/contracts'
import type { Hono } from 'hono'
import type { RedisRoomStore } from '../adapters/pubsub.ts'
import { extractBearerToken, verifyPlayerToken } from '../domain/roomToken.ts'
import { SlidingWindowLimiter } from '../domain/voice.ts'
import { AppError } from '../lib/errors.ts'
import type { HostSession } from './sse.ts'

export type LeaderboardRouteDeps = {
  store: Pick<RedisRoomStore, 'getSnapshot' | 'getVoteStatus' | 'isPlayerKicked'>
  roomTokenSecret: string
  getHostSession: (req: Request) => Promise<HostSession | null>
}

export function registerLeaderboardRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  deps: LeaderboardRouteDeps,
): void {
  const limiter = new SlidingWindowLimiter(40, 60_000)

  app.get('/api/rooms/:code/leaderboard', async (c) => {
    const parsedCode = RoomCode.safeParse(c.req.param('code').toUpperCase())
    if (!parsedCode.success) throw new AppError(404, 'ROOM_NOT_FOUND')
    const roomCode = parsedCode.data

    const authHeader = c.req.header('authorization')
    let viewerPlayerId: string | null = null
    let hostUserId: string | null = null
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
      hostUserId = host.userId
      limiterKey = `host:${host.userId}`
    }

    if (!limiter.allow(`${roomCode}:${limiterKey}`)) {
      throw new AppError(429, 'RATE_LIMITED')
    }

    const snapshot = await deps.store.getSnapshot(roomCode)
    if (!snapshot) throw new AppError(404, 'ROOM_NOT_FOUND')
    if (hostUserId && !snapshot.players.some((p) => p.role === 'host' && p.id === hostUserId)) {
      throw new AppError(403, 'FORBIDDEN')
    }

    const status = await deps.store.getVoteStatus(roomCode, viewerPlayerId)
    const standings = status?.juryStandings ?? []
    const bestBet = standings.find((entry) => entry.predictCorrect) ?? null
    const championScore = snapshot.scores.reduce((max, s) => Math.max(max, s.totalScore), 0)
    const ending = classifyRoundEnding({
      championScore,
      believabilityPole: snapshot.believabilityPole,
      totalBannedHits: snapshot.sabotageCards.filter((card) => card.kind === 'banned').length,
      totalMustHits: snapshot.sabotageCards.filter((card) => card.kind === 'must').length,
    })

    return c.json(
      LeaderboardResponse.parse({
        roomCode,
        juryStandings: standings,
        bestBetPlayerName: bestBet?.displayName ?? null,
        ending,
      }),
    )
  })
}
