import { compareScores, RoomCode, type RoomSnapshot, type SSEEvent } from '@ep/contracts'
import type { Hono } from 'hono'
import type { Pool } from 'pg'
import { z } from 'zod'
import { withMatchScope } from '../adapters/postgres.ts'
import type { RedisRoomStore } from '../adapters/pubsub.ts'
import { type PublishResult, publishGameEnded, scoreToTenScale } from '../adapters/pubsubPublish.ts'
import { extractBearerToken, verifyPlayerToken } from '../domain/roomToken.ts'
import { AppError } from '../lib/errors.ts'
import type { Logger } from '../lib/logger.ts'
import type { HostSession } from './sse.ts'

export type RankedPlayerResult = {
  playerId: string
  displayName: string
  role: 'host' | 'defendant' | 'jury' | 'bot'
  seat: number
  aiScore: number
  crowdScore: number
  totalScore: number
  rank: number
}

export type PersistedMatchSummary = {
  matchId: string | null
  deduplicated: boolean
  winnerPlayerId: string | null
  winnerName: string
  winnerScore: number
  playerCount: number
  rankings: RankedPlayerResult[]
  pubsub: PublishResult
}

export function buildRankedResults(snapshot: RoomSnapshot): RankedPlayerResult[] {
  const scoreByPlayer = new Map(snapshot.scores.map((s) => [s.playerId, s]))
  const candidates = snapshot.players.filter((p) => p.role !== 'host')
  const rows = candidates.map((p) => {
    const score = scoreByPlayer.get(p.id)
    return {
      playerId: p.id,
      displayName: p.displayName,
      role: p.role,
      seat: p.seat,
      aiScore: score?.aiScore ?? 0,
      crowdScore: score?.crowdScore ?? 0,
      totalScore: score?.totalScore ?? 0,
      rank: 0,
    }
  })
  rows.sort(
    (a, b) =>
      compareScores(scoreByPlayer.get(a.playerId), scoreByPlayer.get(b.playerId)) ||
      a.seat - b.seat,
  )
  return rows.map((row, idx) => ({ ...row, rank: idx + 1 }))
}

export async function persistMatchResults(input: {
  pool?: Pool
  snapshot: RoomSnapshot
  hostUserId: string
  idempotencyKey?: string
  estimatedCostUsd?: number
  gcpProjectId?: string
  pubsubTopic?: string
  logger?: Pick<Logger, 'info' | 'warn'>
  fetchFn?: typeof fetch
  getAccessToken?: () => Promise<string>
}): Promise<PersistedMatchSummary> {
  const { snapshot, hostUserId } = input
  const rankings = buildRankedResults(snapshot)
  const winner = rankings[0] ?? null
  const winnerName = (winner?.displayName ?? snapshot.players[0]?.displayName ?? 'Player').slice(
    0,
    32,
  )
  const winnerScore = Math.max(0, Math.min(1000, winner?.totalScore ?? 0))
  const playerCount = Math.max(1, snapshot.players.length)
  const estimatedCostUsd = Math.max(0, input.estimatedCostUsd ?? 0)
  const idemKey = input.idempotencyKey ?? `${snapshot.code}:${snapshot.stageId}:${snapshot.seq}`

  let matchId: string | null = null
  let deduplicated = false

  if (input.pool) {
    const dbOutcome = await withMatchScope(input.pool, { hostUserId }, async (client) => {
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO matches (
          idempotency_key, room_code, stage_id, mode, host_user_id,
          winner_player_id, winner_name, winner_score, player_count, estimated_cost_usd
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        ON CONFLICT (idempotency_key) DO NOTHING
        RETURNING id`,
        [
          idemKey,
          snapshot.code,
          snapshot.stageId,
          snapshot.mode,
          hostUserId,
          winner?.playerId ?? null,
          winnerName,
          winnerScore,
          playerCount,
          estimatedCostUsd,
        ],
      )

      const newId = inserted.rows[0]?.id ?? null
      if (!newId) {
        const existing = await client.query<{ id: string }>(
          'SELECT id FROM matches WHERE idempotency_key = $1',
          [idemKey],
        )
        return { id: existing.rows[0]?.id ?? null, deduplicated: true }
      }

      await client.query('SELECT set_config($1, $2, true)', ['app.current_match_id', newId])

      for (const row of rankings) {
        await client.query(
          `INSERT INTO match_players (match_id, player_id, display_name, role, seat, final_score, rank)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (match_id, player_id) DO NOTHING`,
          [newId, row.playerId, row.displayName, row.role, row.seat, row.totalScore, row.rank],
        )
      }

      const endingKey = snapshot.episodeRun?.unlockedEndingId
      if (!endingKey) return { id: newId, deduplicated: false }
      await client.query(
        `INSERT INTO ending_unlocks (user_id, stage_id, ending_key, match_id)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id, stage_id, ending_key) DO NOTHING`,
        [hostUserId, snapshot.stageId, endingKey, newId],
      )

      return { id: newId, deduplicated: false }
    })
    matchId = dbOutcome.id
    deduplicated = dbOutcome.deduplicated
  }

  const pubsub = deduplicated
    ? ({ mode: 'log', published: false, messageId: null } as const)
    : await publishGameEnded(
        {
          room_code: snapshot.code,
          stage_id: snapshot.stageId,
          winner_name: winnerName,
          winner_score: scoreToTenScale(winnerScore),
          player_count: playerCount,
          estimated_cost_usd: estimatedCostUsd,
        },
        {
          gcpProjectId: input.gcpProjectId,
          topic: input.pubsubTopic,
          matchId: matchId ?? undefined,
          eventId: idemKey,
          logger: input.logger,
          fetchFn: input.fetchFn,
          getAccessToken: input.getAccessToken,
        },
      )

  return {
    matchId,
    deduplicated,
    winnerPlayerId: winner?.playerId ?? null,
    winnerName,
    winnerScore,
    playerCount,
    rankings,
    pubsub,
  }
}

export type ResultsRouteDeps = {
  store: RedisRoomStore
  pool?: Pool
  roomTokenSecret: string
  getHostSession: (req: Request) => Promise<HostSession | null>
  gcpProjectId?: string
  pubsubTopic?: string
  logger?: Pick<Logger, 'info' | 'warn'>
  fetchFn?: typeof fetch
}

const KickBody = z.object({ playerId: z.string().trim().min(1).max(64) }).strict()

export function registerResultsRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  deps: ResultsRouteDeps,
): void {
  app.get('/api/rooms/:code/results', async (c) => {
    const parsedCode = RoomCode.safeParse(c.req.param('code').toUpperCase())
    if (!parsedCode.success) throw new AppError(404, 'ROOM_NOT_FOUND')
    const snapshot = await deps.store.getSnapshot(parsedCode.data)
    if (!snapshot) throw new AppError(404, 'ROOM_NOT_FOUND')

    const hostSession = await deps.getHostSession(c.req.raw)
    const isHost = Boolean(
      hostSession && snapshot.players.some((p) => p.role === 'host' && p.id === hostSession.userId),
    )
    if (!isHost) {
      const token = extractBearerToken(c.req.header('authorization'))
      const claims = token ? verifyPlayerToken(token, deps.roomTokenSecret) : null
      if (!claims || claims.roomCode !== parsedCode.data) throw new AppError(401, 'UNAUTHORIZED')
    }

    const rankings = buildRankedResults(snapshot)
    return c.json({
      roomCode: snapshot.code,
      stageId: snapshot.stageId,
      phase: snapshot.phase,
      rankings,
      runoffTopTwo: rankings.slice(0, 2),
    })
  })

  app.post('/api/rooms/:code/results/commit', async (c) => {
    const parsedCode = RoomCode.safeParse(c.req.param('code').toUpperCase())
    if (!parsedCode.success) throw new AppError(404, 'ROOM_NOT_FOUND')
    const hostSession = await deps.getHostSession(c.req.raw)
    if (!hostSession) throw new AppError(401, 'UNAUTHORIZED')

    const snapshot = await deps.store.getSnapshot(parsedCode.data)
    if (!snapshot) throw new AppError(404, 'ROOM_NOT_FOUND')
    if (!snapshot.players.some((p) => p.role === 'host' && p.id === hostSession.userId)) {
      throw new AppError(403, 'FORBIDDEN')
    }

    const idemHeader = c.req.header('x-idempotency-key')?.trim()
    const summary = await persistMatchResults({
      pool: deps.pool,
      snapshot,
      hostUserId: hostSession.userId,
      idempotencyKey: idemHeader || undefined,
      gcpProjectId: deps.gcpProjectId,
      pubsubTopic: deps.pubsubTopic,
      logger: deps.logger,
      fetchFn: deps.fetchFn,
    })
    return c.json(summary)
  })

  app.post('/api/rooms/:code/kick', async (c) => {
    const parsedCode = RoomCode.safeParse(c.req.param('code').toUpperCase())
    if (!parsedCode.success) throw new AppError(404, 'ROOM_NOT_FOUND')
    const hostSession = await deps.getHostSession(c.req.raw)
    if (!hostSession) throw new AppError(401, 'UNAUTHORIZED')

    let raw: unknown
    try {
      raw = await c.req.json()
    } catch {
      throw new AppError(400, 'BAD_REQUEST')
    }
    const parsed = KickBody.safeParse(raw)
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')

    const snapshot = await deps.store.getSnapshot(parsedCode.data)
    if (!snapshot) throw new AppError(404, 'ROOM_NOT_FOUND')
    if (!snapshot.players.some((p) => p.role === 'host' && p.id === hostSession.userId)) {
      throw new AppError(403, 'FORBIDDEN')
    }
    const target = snapshot.players.find((p) => p.id === parsed.data.playerId && p.role !== 'host')
    if (!target) throw new AppError(404, 'NOT_FOUND')

    const nowMs = Date.now()
    const nextSnapshot: RoomSnapshot = {
      ...snapshot,
      seq: snapshot.seq + 1,
      serverNow: nowMs,
      players: snapshot.players.map((p) => (p.id === target.id ? { ...p, connected: false } : p)),
    }
    const event: SSEEvent = {
      type: 'player.left',
      roomCode: snapshot.code,
      seq: nextSnapshot.seq,
      serverNow: nowMs,
      playerId: target.id,
      reason: 'kicked',
    }
    await deps.store.kickPlayer(snapshot.code, target.id)
    const committed = await deps.store.commitTransition(
      snapshot.seq,
      nextSnapshot,
      event,
      snapshot.phaseEndsAt,
    )
    if (committed.status !== 'ok') throw new AppError(409, 'INVALID_PHASE')
    return c.json({ ok: true, playerId: target.id })
  })
}
