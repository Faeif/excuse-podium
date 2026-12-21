import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { RoomSnapshot, SSEEvent } from '@ep/contracts'
import { GameRules } from '@ep/contracts'
import { Hono } from 'hono'
import { describe, expect, test } from 'vitest'
import type { RedisRoomStore } from '../src/adapters/pubsub.ts'
import { signPlayerToken } from '../src/domain/roomToken.ts'
import { AppError } from '../src/lib/errors.ts'
import { registerCardRoutes } from '../src/routes/cards.ts'

const ROOM_TOKEN_SECRET = 'test-room-token-secret-at-least-32-chars!!'
const scenarioRoot = new URL('../../../packages/scenarios/', import.meta.url)
const rules = GameRules.parse(
  JSON.parse(readFileSync(fileURLToPath(new URL('rules.json', scenarioRoot)), 'utf8')),
)
const deck = JSON.parse(
  readFileSync(fileURLToPath(new URL('deck/th.json', scenarioRoot)), 'utf8'),
) as {
  sabotage: { must: string[]; banned: string[] }
}
const choiceFixture = JSON.parse(
  readFileSync(
    fileURLToPath(
      new URL('../../../packages/contracts/fixtures/challenge-choices.valid.json', import.meta.url),
    ),
    'utf8',
  ),
) as { roomCode: string; challengeRound: number; seat: number; challengeIds: string[] }

function makeSnapshot(phase: RoomSnapshot['phase'] = 'SABOTAGE', challengeRound = 0): RoomSnapshot {
  return {
    code: 'R327',
    mode: 'party',
    locale: 'th',
    stageId: 'classroom-r301',
    phase,
    seq: 1,
    serverNow: Date.now(),
    phaseEndsAt: Date.now() + rules.seconds.sabotage * 1000,
    players: [
      { id: 'def-1', seat: 1, role: 'defendant', displayName: 'D1', connected: true },
      { id: 'jury-1', seat: 2, role: 'jury', displayName: 'J1', connected: true },
    ],
    activeDefendantSeat: 1,
    readyPlayerIds: [],
    sabotageRound: 0,
    challengeRound,
    challengeSelections: [],
    recordingSeats: [],
    believabilityPole: 0,
    sabotageCards: [],
    scores: [],
    episodeRun: null,
    rules,
  }
}

function makeTestApp(
  role: 'jury' | 'defendant' = 'jury',
  phase?: RoomSnapshot['phase'],
  challengeRound = 0,
) {
  let snapshot = makeSnapshot(phase, challengeRound)
  const calls: Array<{ cardId: string; kind: string; word: string; targetSeat: number }> = []
  const store = {
    getSnapshot: async () => snapshot,
    isPlayerKicked: async () => false,
    commitTransition: async (_expected: number, next: RoomSnapshot, event: SSEEvent) => {
      snapshot = next
      return { status: 'ok' as const, snapshot, event }
    },
    throwSabotage: async (
      input: (typeof calls)[number] & { roomCode: string; playerId: string },
    ) => {
      if (input.playerId !== 'jury-1') return { status: 'forbidden' as const }
      calls.push(input)
      const card = {
        id: input.cardId,
        kind: input.kind as 'must' | 'banned',
        word: input.word,
        targetSeat: input.targetSeat,
        thrownByPlayerId: input.playerId,
      }
      return {
        status: 'ok' as const,
        snapshot: { ...snapshot, sabotageCards: [card] },
        event: {
          type: 'card.thrown' as const,
          roomCode: snapshot.code,
          seq: 2,
          serverNow: Date.now(),
          card,
          reassigned: false,
        } satisfies SSEEvent,
      }
    },
  }
  const app = new Hono<{ Variables: { requestId: string } }>()
  registerCardRoutes(app, {
    store: store as unknown as RedisRoomStore,
    roomTokenSecret: ROOM_TOKEN_SECRET,
  })
  app.onError((error, c) =>
    error instanceof AppError
      ? c.json({ error: error.code }, error.status)
      : c.json({ error: 'INTERNAL_ERROR' }, 500),
  )
  const token = signPlayerToken(
    {
      roomCode: snapshot.code,
      playerId: role === 'jury' ? 'jury-1' : 'def-1',
      seat: role === 'jury' ? 2 : 1,
      role,
      exp: Math.floor(Date.now() / 1000) + 60,
    },
    ROOM_TOKEN_SECRET,
  )
  return { app, calls, token }
}

describe('Sabotage route', () => {
  test('rejects custom words before the Redis mutation', async () => {
    const { app, calls, token } = makeTestApp()
    const response = await app.request('/api/rooms/R327/sabotage', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'x-idempotency-key': 'one' },
      body: JSON.stringify({ kind: 'must', word: 'custom', targetSeat: 1 }),
    })
    expect(response.status).toBe(400)
    expect(calls).toHaveLength(0)
  })

  test('accepts only a jury token and a word from the shared deck', async () => {
    const jury = makeTestApp()
    const accepted = await jury.app.request('/api/rooms/R327/sabotage', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${jury.token}`,
        'x-idempotency-key': crypto.randomUUID().replaceAll('-', ''),
      },
      body: JSON.stringify({ kind: 'must', word: deck.sabotage.must[0], targetSeat: 1 }),
    })
    expect(accepted.status).toBe(200)
    expect(jury.calls).toHaveLength(1)

    const defendant = makeTestApp('defendant')
    const denied = await defendant.app.request('/api/rooms/R327/sabotage', {
      method: 'POST',
      headers: { authorization: `Bearer ${defendant.token}`, 'x-idempotency-key': 'one' },
      body: JSON.stringify({ kind: 'must', word: deck.sabotage.must[0], targetSeat: 1 }),
    })
    expect(denied.status).toBe(403)
    expect((await denied.json()).error).toBe('FORBIDDEN')
  })

  test('returns the same private challenge choices and stores one player selection', async () => {
    const { app, token } = makeTestApp('defendant', 'CHALLENGE', choiceFixture.challengeRound)
    const optionsResponse = await app.request('/api/rooms/R327/challenge/options', {
      headers: { authorization: `Bearer ${token}` },
    })
    expect(optionsResponse.status).toBe(200)
    const options = await optionsResponse.json()
    expect(options.options.map((item: { id: string }) => item.id)).toEqual(
      choiceFixture.challengeIds,
    )

    const selectedResponse = await app.request('/api/rooms/R327/challenge', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        'x-idempotency-key': crypto.randomUUID().replaceAll('-', ''),
      },
      body: JSON.stringify({ challengeId: choiceFixture.challengeIds[0] }),
    })
    expect(selectedResponse.status).toBe(200)
    const selected = await selectedResponse.json()
    expect(selected.selection).toMatchObject({
      seat: choiceFixture.seat,
      challengeId: choiceFixture.challengeIds[0],
      autoPicked: false,
    })
    expect(selected.snapshot.challengeSelections).toEqual([selected.selection])
  })
})
