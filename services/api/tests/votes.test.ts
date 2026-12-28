import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { GameRules, type RoomSnapshot } from '@ep/contracts'
import { Hono } from 'hono'
import { describe, expect, it, vi } from 'vitest'
import type { RedisRoomStore, RoomPubSubHub } from '../src/adapters/pubsub.ts'
import { signPlayerToken } from '../src/domain/roomToken.ts'
import { AppError } from '../src/lib/errors.ts'
import { registerVoteRoutes } from '../src/routes/votes.ts'

const ROOM_TOKEN_SECRET = 'v'.repeat(32)
const rulesPath = fileURLToPath(new URL('../../../packages/scenarios/rules.json', import.meta.url))
const rules = GameRules.parse(JSON.parse(readFileSync(rulesPath, 'utf8')))

function makeSnapshot(phase: RoomSnapshot['phase'] = 'SHOWTIME'): RoomSnapshot {
  const now = Date.now()
  return {
    code: 'R327',
    mode: 'party',
    locale: 'th',
    stageId: 'classroom-r301',
    phase,
    seq: 1,
    serverNow: now,
    phaseEndsAt: now + 30_000,
    players: [
      { id: 'host-1', seat: 0, role: 'host', displayName: 'โฮสต์', connected: true },
      { id: 'def-1', seat: 1, role: 'defendant', displayName: 'บอส', connected: true },
      { id: 'def-2', seat: 2, role: 'defendant', displayName: 'มายด์', connected: true },
      { id: 'bot-1', seat: 3, role: 'bot', displayName: 'Bot Nova', connected: true },
      { id: 'jury-1', seat: 4, role: 'jury', displayName: 'ปาล์ม', connected: true },
    ],
    activeDefendantSeat: phase === 'SHOWTIME' ? 1 : null,
    readyPlayerIds: [],
    sabotageRound: 1,
    challengeRound: 1,
    challengeSelections: [],
    recordingSeats: [],
    believabilityPole: 0,
    sabotageCards: [],
    scores: [
      {
        playerId: 'def-1',
        aiScore: 700,
        crowdScore: 700,
        totalScore: 700,
        mysteryHidden: false,
        titles: [],
      },
      {
        playerId: 'def-2',
        aiScore: 680,
        crowdScore: 680,
        totalScore: 680,
        mysteryHidden: false,
        titles: [],
      },
    ],
    episodeRun: null,
    rules,
  }
}

function makeTestApp(
  snapshot: RoomSnapshot,
  opts?: { getHostSession?: () => Promise<{ userId: string } | null> },
) {
  const submitPrediction = vi.fn(async () => ({
    status: 'ok' as const,
    targetSeat: 1,
    predictionCount: 1,
  }))
  const submitVote = vi.fn(async () => ({
    status: 'ok' as const,
    phase: 'SHOWTIME' as const,
    capCount: 1,
    savedCount: 0,
  }))
  const enqueueReaction = vi.fn()
  const store = {
    getSnapshot: vi.fn(async () => snapshot),
    isPlayerKicked: vi.fn(async () => false),
    submitPrediction,
    submitVote,
    getVoteStatus: vi.fn(async () => ({
      phase: snapshot.phase,
      myPredictionSeat: 1,
      myVoteBySeat: {},
      tallies: { '1': { capCount: 1, savedCount: 0 } },
      runoff: { needsRunoff: true, gap: 20, threshold: 30, finalistSeats: [1, 2] },
      mySnipes: [],
      juryStandings: [],
    })),
  } as unknown as RedisRoomStore
  const hub = { enqueueReaction } as unknown as RoomPubSubHub
  const app = new Hono<{ Variables: { requestId: string } }>()
  app.onError((err, c) =>
    err instanceof AppError
      ? c.json({ error: err.code }, err.status)
      : c.json({ error: 'INTERNAL_ERROR' }, 500),
  )
  registerVoteRoutes(app, {
    store,
    hub,
    roomTokenSecret: ROOM_TOKEN_SECRET,
    getHostSession: opts?.getHostSession ?? (async () => null),
  })
  return { app, submitPrediction, submitVote, enqueueReaction }
}

const tokenFor = (playerId: string, role: 'host' | 'defendant' | 'jury' | 'bot', seat: number) =>
  signPlayerToken(
    { roomCode: 'R327', playerId, role, seat, exp: Math.floor(Date.now() / 1000) + 3600 },
    ROOM_TOKEN_SECRET,
  )

describe('votes routes (unit)', () => {
  it('blocks BOT and defendant players from voting or predicting with 403', async () => {
    const { app } = makeTestApp(makeSnapshot('SHOWTIME'))
    const botToken = tokenFor('bot-1', 'bot', 3)
    const defToken = tokenFor('def-1', 'defendant', 1)

    const botVote = await app.request('/api/rooms/R327/vote', {
      method: 'POST',
      headers: { authorization: `Bearer ${botToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ seat: 1, choice: 'cap' }),
    })
    expect(botVote.status).toBe(403)

    const defVote = await app.request('/api/rooms/R327/vote', {
      method: 'POST',
      headers: { authorization: `Bearer ${defToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ seat: 1, choice: 'saved' }),
    })
    expect(defVote.status).toBe(403)

    const botReact = await app.request('/api/rooms/R327/react', {
      method: 'POST',
      headers: { authorization: `Bearer ${botToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ stickerId: 'sticker.cross', count: 1 }),
    })
    expect(botReact.status).toBe(403)
  })

  it('rejects wrong phase requests with INVALID_PHASE', async () => {
    const { app } = makeTestApp(makeSnapshot('LOBBY'))
    const juryToken = tokenFor('jury-1', 'jury', 4)

    const res = await app.request('/api/rooms/R327/vote', {
      method: 'POST',
      headers: { authorization: `Bearer ${juryToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ seat: 1, choice: 'cap' }),
    })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: 'INVALID_PHASE' })
  })

  it('enqueues server-weighted reaction bursts during SHOWTIME', async () => {
    const { app, enqueueReaction } = makeTestApp(makeSnapshot('SHOWTIME'))
    const juryToken = tokenFor('jury-1', 'jury', 4)

    const res = await app.request('/api/rooms/R327/react', {
      method: 'POST',
      headers: { authorization: `Bearer ${juryToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ stickerId: 'sticker.cross', count: 3 }),
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      accepted: 3,
      stickerId: 'sticker.cross',
      poleDelta: -12,
    })
    expect(enqueueReaction).toHaveBeenCalledTimes(3)
    expect(enqueueReaction).toHaveBeenCalledWith('R327', 'sticker.cross', -4)
  })

  it('returns 401 without a valid room token on GET /votes and 403 for non-host signed-in users', async () => {
    const { app } = makeTestApp(makeSnapshot('SHOWTIME'))
    const res = await app.request('/api/rooms/R327/votes')
    expect(res.status).toBe(401)

    const { app: foreignHostApp } = makeTestApp(makeSnapshot('SHOWTIME'), {
      getHostSession: async () => ({ userId: 'other-user-not-host' }),
    })
    const idor = await foreignHostApp.request('/api/rooms/R327/votes')
    expect(idor.status).toBe(403)
  })
})
