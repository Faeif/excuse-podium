import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { GameRules, type RoomSnapshot, type SSEEvent, type TurnRequest } from '@ep/contracts'
import { Hono } from 'hono'
import { describe, expect, test } from 'vitest'
import type { RedisRoomStore } from '../src/adapters/pubsub.ts'
import type { PublishResult } from '../src/adapters/pubsubPublish.ts'
import { signPlayerToken } from '../src/domain/roomToken.ts'
import { AppError } from '../src/lib/errors.ts'
import { registerRecordingRoutes } from '../src/routes/recording.ts'

const secret = 'test-room-token-secret-at-least-32-chars!!'
const rulesUrl = new URL('../../../packages/scenarios/rules.json', import.meta.url)
const rules = GameRules.parse(JSON.parse(readFileSync(fileURLToPath(rulesUrl), 'utf8')))

function testApp(
  role: 'defendant' | 'jury' = 'defendant',
  stage: 'capturing' | 'finalizing' = 'capturing',
  revoked = false,
  verifyUpload = false,
  publishTurn?: (request: TurnRequest) => Promise<PublishResult>,
) {
  let snapshot: RoomSnapshot = {
    code: 'R327',
    mode: 'party',
    locale: 'th',
    stageId: 'classroom-r301',
    phase: 'SHOWTIME',
    seq: 1,
    serverNow: Date.now(),
    phaseEndsAt: Date.now() + 10_000,
    players: [
      { id: 'def-1', seat: 1, role: 'defendant', displayName: 'D1', connected: true },
      { id: 'jury-1', seat: 2, role: 'jury', displayName: 'J1', connected: true },
    ],
    activeDefendantSeat: 1,
    readyPlayerIds: [],
    sabotageRound: 0,
    challengeRound: 1,
    challengeSelections: [],
    recordingSeats: [{ seat: 1, status: 'recording' }],
    recordingWindow: { id: 1, stage, captureEndsAt: Date.now() + 10_000 },
    believabilityPole: 0,
    sabotageCards: [],
    scores: [],
    episodeRun: null,
    rules,
  }
  let privatePayload: unknown = null
  let publishedEvent: SSEEvent | null = null
  const queued: TurnRequest[] = []
  const store = {
    enqueueTurnRequest: async (request: TurnRequest) => queued.push(request),
    getSnapshot: async () => snapshot,
    isPlayerKicked: async () => revoked,
    getRecordingTranscript: async () =>
      (privatePayload as { transcript?: string } | null)?.transcript ?? null,
    getRecordingObjectKey: async () =>
      (privatePayload as { objectKey?: string } | null)?.objectKey ?? null,
    commitTransition: async (
      _seq: number,
      next: RoomSnapshot,
      event: SSEEvent,
      _deadline: number | null,
      _idempotency: string,
      privateRecording?: unknown,
    ) => {
      snapshot = next
      publishedEvent = event
      privatePayload = privateRecording ?? null
      return { status: 'ok' as const, snapshot, event }
    },
  }
  const app = new Hono<{ Variables: { requestId: string } }>()
  registerRecordingRoutes(app, {
    store: store as unknown as RedisRoomStore,
    roomTokenSecret: secret,
    verifyUpload: async () => verifyUpload,
    publishTurn,
  })
  app.onError((error, c) =>
    error instanceof AppError
      ? c.json({ error: error.code }, error.status)
      : c.json({ error: 'INTERNAL_ERROR' }, 500),
  )
  const token = signPlayerToken(
    {
      roomCode: 'R327',
      playerId: role === 'defendant' ? 'def-1' : 'jury-1',
      seat: role === 'defendant' ? 1 : 2,
      role,
      exp: Math.floor(Date.now() / 1000) + 60,
    },
    secret,
  )
  return {
    app,
    getSnapshot: () => snapshot,
    getPrivatePayload: () => privatePayload,
    getEvent: () => publishedEvent,
    queued,
    token,
  }
}

describe('Recording status route', () => {
  test('fails closed when no upload provider is configured', async () => {
    const { app, token } = testApp()
    const response = await app.request('/api/rooms/R327/recording-upload', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        'x-idempotency-key': 'no-storage',
      },
      body: JSON.stringify({ recordingId: 1, contentType: 'audio/webm', sizeBytes: 4 }),
    })
    expect(response.status).toBe(503)
  })
  test('does not accept an uploaded status for an object without an upload intent', async () => {
    const { app, token, getSnapshot } = testApp()
    const response = await app.request('/api/rooms/R327/recording-status', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        'x-idempotency-key': 'missing-intent',
      },
      body: JSON.stringify({
        recordingId: 1,
        status: 'uploaded',
        objectKey: 'rooms/R327/s1-unverified.webm',
      }),
    })
    expect(response.status).toBe(409)
    expect(getSnapshot().recordingSeats[0]?.status).toBe('recording')
  })
  test('rejects a revoked player token', async () => {
    const { app, token } = testApp('defendant', 'capturing', true)
    const response = await app.request('/api/rooms/R327/recording-status', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        'x-idempotency-key': 'revoked',
      },
      body: JSON.stringify({ recordingId: 1, status: 'typed' }),
    })
    expect(response.status).toBe(401)
  })
  test('finishes upload finalization immediately after the last pending seat', async () => {
    const { app, getSnapshot, token } = testApp('defendant', 'finalizing')
    const body = JSON.stringify({ recordingId: 1, status: 'typed', transcript: 'คำแก้ตัวของฉัน' })
    const request = () =>
      app.request('/api/rooms/R327/recording-status', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
          'x-idempotency-key': 'typed',
        },
        body,
      })
    const before = Date.now()
    expect((await request()).status).toBe(200)
    expect(getSnapshot().phaseEndsAt).toBeGreaterThanOrEqual(before)
    expect(getSnapshot().phaseEndsAt).toBeLessThanOrEqual(Date.now())
    expect((await request()).status).toBe(200)
  })

  test('rejects results for an older capture', async () => {
    const { app, token } = testApp()
    const response = await app.request('/api/rooms/R327/recording-status', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        'x-idempotency-key': 'old',
      },
      body: JSON.stringify({ recordingId: 0, status: 'typed', transcript: 'คำแก้ตัว' }),
    })
    expect(response.status).toBe(409)
  })

  test('keeps typed transcript private while committing its status', async () => {
    const { app, token, getSnapshot, getPrivatePayload, getEvent } = testApp()
    const response = await app.request('/api/rooms/R327/recording-status', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        'x-idempotency-key': 'text',
      },
      body: JSON.stringify({ recordingId: 1, status: 'typed', transcript: 'คำแก้ตัวของฉัน' }),
    })
    expect(response.status).toBe(200)
    expect(getPrivatePayload()).toMatchObject({
      recordingId: 1,
      seat: 1,
      transcript: 'คำแก้ตัวของฉัน',
    })
    expect(JSON.stringify(getSnapshot())).not.toContain('คำแก้ตัวของฉัน')
    expect(JSON.stringify(getEvent())).not.toContain('คำแก้ตัวของฉัน')
  })

  test('rejects typed transcript containing hidden control characters', async () => {
    const { app, token, getPrivatePayload } = testApp()
    const response = await app.request('/api/rooms/R327/recording-status', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        'x-idempotency-key': 'badtext',
      },
      body: JSON.stringify({ recordingId: 1, status: 'typed', transcript: 'a\u200bb' }),
    })
    expect(response.status).toBe(400)
    expect(getPrivatePayload()).toBeNull()
  })
  test('persists a defendant upload status into the reconnectable room snapshot', async () => {
    const { app, getSnapshot, token } = testApp('defendant', 'capturing', false, true)
    const response = await app.request('/api/rooms/R327/recording-status', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        'x-idempotency-key': 'recorded',
      },
      body: JSON.stringify({
        recordingId: 1,
        status: 'uploaded',
        objectKey: 'rooms/R327/s1-turn123.webm',
      }),
    })
    expect(response.status).toBe(200)
    expect(getSnapshot().recordingSeats).toEqual([{ seat: 1, status: 'uploaded' }])
  })

  test.each([
    { heard: 'หมากินการบ้านครับ', expected: 'หมากินการบ้านครับ' },
    { heard: undefined, expected: '' },
  ])(
    'judges receive the words spoken in a voice recording: $heard',
    async ({ heard, expected }) => {
      const { app, queued, getEvent, token } = testApp('defendant', 'capturing', false, true)
      const response = await app.request('/api/rooms/R327/recording-status', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
          'x-idempotency-key': 'spoken',
        },
        body: JSON.stringify({
          recordingId: 1,
          status: 'uploaded',
          objectKey: 'rooms/R327/s1-turn123.webm',
          transcript: heard,
        }),
      })
      expect(response.status).toBe(200)
      expect(queued).toHaveLength(1)
      expect(queued[0]).toMatchObject({
        inputMethod: 'voice',
        transcript: expected,
        audioClipKey: 'rooms/R327/s1-turn123.webm',
      })
      expect(JSON.stringify(getEvent())).not.toContain('หมากินการบ้าน')
    },
  )

  test('rejects jury status writes', async () => {
    const { app, getSnapshot, token } = testApp('jury')
    const response = await app.request('/api/rooms/R327/recording-status', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        'x-idempotency-key': 'blocked',
      },
      body: JSON.stringify({
        recordingId: 1,
        status: 'uploaded',
        objectKey: 'rooms/R327/s2-turn123.webm',
      }),
    })
    expect(response.status).toBe(403)
    expect(getSnapshot().recordingSeats).toEqual([{ seat: 1, status: 'recording' }])
  })

  test('dispatches turn via Pub/Sub push when configured without duplicating Redis queue', async () => {
    const published: TurnRequest[] = []
    const { app, queued, token } = testApp('defendant', 'capturing', false, false, async (req) => {
      published.push(req)
      return { mode: 'pubsub', published: true, messageId: 'msg-1' }
    })
    const response = await app.request('/api/rooms/R327/recording-status', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        'x-idempotency-key': 'pubsub-ok',
      },
      body: JSON.stringify({ recordingId: 1, status: 'typed', transcript: 'รถติดมากครับ' }),
    })
    expect(response.status).toBe(200)
    expect(published).toHaveLength(1)
    expect(queued).toHaveLength(0)
  })

  test('falls back to Redis queue automatically when Pub/Sub publish fails', async () => {
    const { app, queued, token } = testApp('defendant', 'capturing', false, false, async () => ({
      mode: 'pubsub',
      published: false,
      messageId: null,
      error: '503 unavailable',
    }))
    const response = await app.request('/api/rooms/R327/recording-status', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        'x-idempotency-key': 'pubsub-fallback',
      },
      body: JSON.stringify({ recordingId: 1, status: 'typed', transcript: 'เน็ตหลุดครับ' }),
    })
    expect(response.status).toBe(200)
    expect(queued).toHaveLength(1)
    expect(queued[0]?.transcript).toBe('เน็ตหลุดครับ')
  })
})
