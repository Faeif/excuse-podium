import { GameRules, type RoomSnapshot, type VoteStatusResponse } from '@ep/contracts'
import { Hono } from 'hono'
import { describe, expect, test } from 'vitest'
import rulesJson from '../../../packages/scenarios/rules.json' with { type: 'json' }
import { signPlayerToken } from '../src/domain/roomToken.ts'
import { AppError } from '../src/lib/errors.ts'
import { registerCustomCardRoutes } from '../src/routes/customCards.ts'
import { registerLeaderboardRoutes } from '../src/routes/leaderboard.ts'

const SECRET = 'test-room-token-secret-1234567890-abcdef'
const rules = GameRules.parse(rulesJson)

function makeSnapshot(overrides: Partial<RoomSnapshot> = {}): RoomSnapshot {
  return {
    code: 'ABCD',
    mode: 'party',
    locale: 'th',
    stageId: 'classroom-r301',
    phase: 'RESULTS',
    seq: 10,
    serverNow: 1_700_000_000_000,
    phaseEndsAt: null,
    players: [
      { id: 'host-1', seat: 0, role: 'host', displayName: 'Host', connected: true },
      { id: 'def-1', seat: 1, role: 'defendant', displayName: 'Boss', connected: true },
      { id: 'jury-1', seat: 4, role: 'jury', displayName: 'Palm', connected: true },
    ],
    activeDefendantSeat: null,
    readyPlayerIds: [],
    sabotageRound: 1,
    challengeRound: 1,
    challengeSelections: [],
    recordingSeats: [],
    believabilityPole: 12,
    sabotageCards: [
      { id: 'c1', kind: 'must', word: 'หมูกระทะ', targetSeat: 1, thrownByPlayerId: 'jury-1' },
    ],
    scores: [
      {
        playerId: 'def-1',
        aiScore: 680,
        crowdScore: 80,
        totalScore: 760,
        mysteryHidden: false,
        titles: [],
      },
    ],
    episodeRun: null,
    rules,
    ...overrides,
  }
}

function makeApp(snapshot: RoomSnapshot, hostUserId: string | null = null) {
  const app = new Hono<{ Variables: { requestId: string } }>()
  app.onError((err, c) => {
    if (err instanceof AppError) return c.json({ error: err.code }, err.status)
    return c.json({ error: 'INTERNAL_ERROR' }, 500)
  })
  const voteStatus: VoteStatusResponse = {
    phase: 'RESULTS',
    myPredictionSeat: 1,
    myVoteBySeat: {},
    tallies: {},
    runoff: { needsRunoff: false, gap: 0, threshold: 30, finalistSeats: [1] },
    mySnipes: [],
    juryStandings: [
      {
        playerId: 'jury-1',
        displayName: 'Palm',
        predictedSeat: 1,
        predictCorrect: true,
        rankBonus: 300,
        predictBonus: 300,
        snipeCount: 0,
        snipeBonus: 0,
        totalBonus: 600,
        rank: 1,
      },
    ],
  }
  const store = {
    getSnapshot: async () => snapshot,
    getVoteStatus: async () => voteStatus,
    isPlayerKicked: async () => false,
  }
  registerLeaderboardRoutes(app, {
    store,
    roomTokenSecret: SECRET,
    getHostSession: async () => (hostUserId ? { userId: hostUserId } : null),
  })
  registerCustomCardRoutes(app, {
    store,
    roomTokenSecret: SECRET,
    getHostSession: async () => (hostUserId ? { userId: hostUserId } : null),
  })
  return app
}

function juryToken(playerId = 'jury-1', seat = 4) {
  return signPlayerToken(
    {
      roomCode: 'ABCD',
      playerId,
      role: 'jury',
      seat,
      exp: Math.floor(Date.now() / 1000) + 3600,
    },
    SECRET,
  )
}

describe('GP-08 party extras routes', () => {
  test('returns leaderboard with jury standings, best bet, and deterministic ending', async () => {
    const app = makeApp(makeSnapshot())
    const res = await app.request('/api/rooms/ABCD/leaderboard', {
      headers: { authorization: `Bearer ${juryToken()}` },
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.bestBetPlayerName).toBe('Palm')
    expect(body.ending.kind).toBe('good')
    expect(body.juryStandings[0].rankBonus).toBe(300)
  })

  test('rejects unauthenticated leaderboard requests', async () => {
    const app = makeApp(makeSnapshot())
    const res = await app.request('/api/rooms/ABCD/leaderboard')
    expect(res.status).toBe(401)
  })

  test('filters unsafe custom cards with 422 and queues safe cards for host moderation', async () => {
    const app = makeApp(makeSnapshot({ phase: 'SABOTAGE' }), 'host-1')
    const token = juryToken()

    const unsafe = await app.request('/api/rooms/ABCD/cards/custom', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ kind: 'banned', word: 'nsfw content' }),
    })
    expect(unsafe.status).toBe(422)

    const created = await app.request('/api/rooms/ABCD/cards/custom', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ kind: 'must', word: 'ชาไข่มุก' }),
    })
    expect(created.status).toBe(201)
    const card = await created.json()
    expect(card.status).toBe('pending')

    const approved = await app.request(`/api/rooms/ABCD/cards/custom/${card.id}/moderate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ decision: 'approved' }),
    })
    expect(approved.status).toBe(200)
    expect((await approved.json()).status).toBe('approved')
  })

  test('blocks non-host from moderating custom cards', async () => {
    const app = makeApp(makeSnapshot({ phase: 'SABOTAGE' }), null)
    const res = await app.request('/api/rooms/ABCD/cards/custom/cc_missing/moderate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ decision: 'approved' }),
    })
    expect(res.status).toBe(401)
  })
})
