import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  type CustomCardEntry,
  GameRules,
  MAX_CUSTOM_CARDS_PER_ROOM,
  type RoomSnapshot,
  type SSEEvent,
} from '@ep/contracts'
import { Hono } from 'hono'
import { describe, expect, test } from 'vitest'
import type { RedisRoomStore } from '../src/adapters/pubsub.ts'
import { signPlayerToken } from '../src/domain/roomToken.ts'
import { AppError } from '../src/lib/errors.ts'
import { registerCardRoutes } from '../src/routes/cards.ts'
import { registerCustomCardRoutes } from '../src/routes/customCards.ts'

const SECRET = 'test-custom-cards-secret-at-least-32-chars!!'
const scenarioRoot = new URL('../../../packages/scenarios/', import.meta.url)
const rules = GameRules.parse(
  JSON.parse(readFileSync(fileURLToPath(new URL('rules.json', scenarioRoot)), 'utf8')),
)

function makeHarness() {
  let snapshot: RoomSnapshot = {
    code: 'R327',
    mode: 'party',
    locale: 'th',
    stageId: 'classroom-r301',
    phase: 'SABOTAGE',
    seq: 1,
    serverNow: Date.now(),
    phaseEndsAt: Date.now() + 25_000,
    players: [
      { id: 'host-1', seat: 0, role: 'host', displayName: 'Host', connected: true },
      { id: 'def-1', seat: 1, role: 'defendant', displayName: 'Boss', connected: true },
      { id: 'jury-1', seat: 2, role: 'jury', displayName: 'Palm', connected: true },
      { id: 'jury-2', seat: 3, role: 'jury', displayName: 'Mind', connected: true },
    ],
    activeDefendantSeat: 1,
    readyPlayerIds: [],
    sabotageRound: 0,
    challengeRound: 0,
    challengeSelections: [],
    recordingSeats: [],
    believabilityPole: 0,
    sabotageCards: [],
    scores: [],
    episodeRun: null,
    rules,
  }

  const cards = new Map<string, CustomCardEntry>()

  const store = {
    getSnapshot: async () => snapshot,
    isPlayerKicked: async () => false,
    listCustomCards: async () => [...cards.values()].sort((a, b) => a.createdAt - b.createdAt),
    addCustomCard: async (_code: string, card: CustomCardEntry) => {
      if (cards.size >= MAX_CUSTOM_CARDS_PER_ROOM) {
        return { status: 'quota_exceeded' as const }
      }
      cards.set(card.id, card)
      return { status: 'ok' as const, card }
    },
    moderateCustomCard: async (
      _code: string,
      cardId: string,
      decision: 'approved' | 'rejected',
    ) => {
      const existing = cards.get(cardId)
      if (!existing) return null
      const updated = { ...existing, status: decision }
      cards.set(cardId, updated)
      return updated
    },
    hasApprovedCustomCard: async (_code: string, kind: 'must' | 'banned', word: string) =>
      [...cards.values()].some(
        (c) => c.status === 'approved' && c.kind === kind && c.word === word,
      ),
    throwSabotage: async (input: {
      cardId: string
      kind: 'must' | 'banned'
      word: string
      targetSeat: number
      playerId: string
    }) => {
      const card = {
        id: input.cardId,
        kind: input.kind,
        word: input.word,
        targetSeat: input.targetSeat,
        thrownByPlayerId: input.playerId,
      }
      snapshot = {
        ...snapshot,
        seq: snapshot.seq + 1,
        sabotageCards: [...snapshot.sabotageCards, card],
      }
      return {
        status: 'ok' as const,
        snapshot,
        event: {
          type: 'card.thrown' as const,
          roomCode: snapshot.code,
          seq: snapshot.seq,
          serverNow: Date.now(),
          card,
          reassigned: false,
        } satisfies SSEEvent,
      }
    },
  }

  const app = new Hono<{ Variables: { requestId: string } }>()
  const deps = {
    store: store as unknown as RedisRoomStore,
    roomTokenSecret: SECRET,
    getHostSession: async (req: Request) => {
      const userId = req.headers.get('x-test-host')
      return userId ? { userId, name: 'Host' } : null
    },
  }
  registerCardRoutes(app, deps)
  registerCustomCardRoutes(app, deps)
  app.onError((err, c) =>
    err instanceof AppError
      ? c.json({ error: err.code }, err.status)
      : c.json({ error: 'INTERNAL_ERROR' }, 500),
  )

  const sign = (playerId: string, seat: number, role: 'jury' | 'defendant') =>
    signPlayerToken(
      { roomCode: 'R327', playerId, seat, role, exp: Math.floor(Date.now() / 1000) + 120 },
      SECRET,
    )

  return {
    app,
    jury1Token: sign('jury-1', 2, 'jury'),
    jury2Token: sign('jury-2', 3, 'jury'),
  }
}

describe('Custom card moderation & sabotage deck integration', () => {
  test('filters unsafe words, gates pending cards from deck, and lets approved cards be thrown', async () => {
    const { app, jury1Token, jury2Token } = makeHarness()

    // 1. Unsafe words blocked by PG filter (checkSafeText + comment-filter.json) with 422
    const unsafe = await app.request('/api/rooms/R327/cards/custom', {
      method: 'POST',
      headers: { authorization: `Bearer ${jury1Token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ kind: 'must', word: 'ลามก' }),
    })
    expect(unsafe.status).toBe(422)

    const unsafeBlocked = await app.request('/api/rooms/R327/cards/custom', {
      method: 'POST',
      headers: { authorization: `Bearer ${jury1Token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ kind: 'banned', word: 'fuck' }),
    })
    expect(unsafeBlocked.status).toBe(422)

    // 2. Clean custom card enters pending queue
    const created = await app.request('/api/rooms/R327/cards/custom', {
      method: 'POST',
      headers: { authorization: `Bearer ${jury1Token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ kind: 'must', word: 'ชานมไข่มุก' }),
    })
    expect(created.status).toBe(201)
    const { card } = (await created.json()) as { card: CustomCardEntry }
    expect(card.status).toBe('pending')

    // 3. Pending card is hidden from other jurors and CANNOT be thrown yet
    const jury2ListBefore = await app.request('/api/rooms/R327/cards/custom', {
      headers: { authorization: `Bearer ${jury2Token}` },
    })
    expect((await jury2ListBefore.json()).cards).toEqual([])

    const throwPending = await app.request('/api/rooms/R327/sabotage', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${jury1Token}`,
        'content-type': 'application/json',
        'x-idempotency-key': 'pending-try-1',
      },
      body: JSON.stringify({ kind: 'must', word: 'ชานมไข่มุก', targetSeat: 1 }),
    })
    expect(throwPending.status).toBe(400)

    // 4. Non-host cannot moderate (401 unauthenticated, 403 wrong host)
    const modNoAuth = await app.request(`/api/rooms/R327/cards/custom/${card.id}/moderate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ decision: 'approved' }),
    })
    expect(modNoAuth.status).toBe(401)

    const modWrongHost = await app.request(`/api/rooms/R327/cards/custom/${card.id}/moderate`, {
      method: 'POST',
      headers: { 'x-test-host': 'other-user', 'content-type': 'application/json' },
      body: JSON.stringify({ decision: 'approved' }),
    })
    expect(modWrongHost.status).toBe(403)

    // 5. Room host approves -> now visible to all jurors AND throwable onto the sabotage stage!
    const approved = await app.request(`/api/rooms/R327/cards/custom/${card.id}/moderate`, {
      method: 'POST',
      headers: { 'x-test-host': 'host-1', 'content-type': 'application/json' },
      body: JSON.stringify({ decision: 'approved' }),
    })
    expect(approved.status).toBe(200)
    expect((await approved.json()).card.status).toBe('approved')

    const jury2ListAfter = await app.request('/api/rooms/R327/cards/custom', {
      headers: { authorization: `Bearer ${jury2Token}` },
    })
    expect((await jury2ListAfter.json()).cards).toHaveLength(1)

    const throwApproved = await app.request('/api/rooms/R327/sabotage', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${jury2Token}`,
        'content-type': 'application/json',
        'x-idempotency-key': 'approved-throw-1',
      },
      body: JSON.stringify({ kind: 'must', word: 'ชานมไข่มุก', targetSeat: 1 }),
    })
    expect(throwApproved.status).toBe(200)
    const thrownBody = await throwApproved.json()
    expect(thrownBody.card.word).toBe('ชานมไข่มุก')
    expect(thrownBody.snapshot.sabotageCards).toHaveLength(1)
  })

  test('rejected custom card stays blocked from sabotage deck', async () => {
    const { app, jury1Token } = makeHarness()
    const created = await app.request('/api/rooms/R327/cards/custom', {
      method: 'POST',
      headers: { authorization: `Bearer ${jury1Token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ kind: 'banned', word: 'แมวส้ม' }),
    })
    const { card } = (await created.json()) as { card: CustomCardEntry }

    const rejected = await app.request(`/api/rooms/R327/cards/custom/${card.id}/moderate`, {
      method: 'POST',
      headers: { 'x-test-host': 'host-1', 'content-type': 'application/json' },
      body: JSON.stringify({ decision: 'rejected' }),
    })
    expect(rejected.status).toBe(200)
    expect((await rejected.json()).card.status).toBe('rejected')

    const throwRejected = await app.request('/api/rooms/R327/sabotage', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${jury1Token}`,
        'content-type': 'application/json',
        'x-idempotency-key': 'rejected-try-1',
      },
      body: JSON.stringify({ kind: 'banned', word: 'แมวส้ม', targetSeat: 1 }),
    })
    expect(throwRejected.status).toBe(400)
  })
})
