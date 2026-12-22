import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { GameRules, TurnRequest } from '@ep/contracts'
import { Hono } from 'hono'
import { describe, expect, it, vi } from 'vitest'
import type { RedisRoomStore } from '../src/adapters/pubsub.ts'
import {
  isValidMediaKey,
  parseByteRange,
  signMediaToken,
  verifyMediaToken,
} from '../src/domain/mediaToken.ts'
import { signPlayerToken } from '../src/domain/roomToken.ts'
import { AppError } from '../src/lib/errors.ts'
import { registerRecordingRoutes } from '../src/routes/recording.ts'

const SECRET = 'test-secret-key-for-ai07-media-tokens'

describe('mediaToken & HTTP 206 byte range parser', () => {
  it('signs and verifies valid media tokens and rejects tampering or expiry', () => {
    const expMs = Date.now() + 60_000
    const sig = signMediaToken({ roomCode: 'R327', kind: 'tts', key: 'turn-1.mp3', expMs }, SECRET)
    expect(
      verifyMediaToken({ roomCode: 'R327', kind: 'tts', key: 'turn-1.mp3', expMs, sig }, SECRET),
    ).toBe(true)
    expect(
      verifyMediaToken({ roomCode: 'R999', kind: 'tts', key: 'turn-1.mp3', expMs, sig }, SECRET),
    ).toBe(false)
    expect(
      verifyMediaToken(
        { roomCode: 'R327', kind: 'tts', key: 'turn-1.mp3', expMs: Date.now() - 10, sig },
        SECRET,
      ),
    ).toBe(false)
    expect(isValidMediaKey('../escape.mp3')).toBe(false)
    expect(isValidMediaKey('s1-rec-5-tts.mp3')).toBe(true)
  })

  it('parses RFC 9110 Range headers accurately for Safari playback', () => {
    expect(parseByteRange(undefined, 10)).toEqual({ status: 200, start: 0, end: 9 })
    expect(parseByteRange('bytes=0-3', 10)).toEqual({ status: 206, start: 0, end: 3 })
    expect(parseByteRange('bytes=6-', 10)).toEqual({ status: 206, start: 6, end: 9 })
    expect(parseByteRange('bytes=-4', 10)).toEqual({ status: 206, start: 6, end: 9 })
    expect(parseByteRange('bytes=10-12', 10)).toEqual({ status: 416 })
    expect(parseByteRange('bytes=5-2', 10)).toEqual({ status: 416 })
  })
})

describe('AI-07 recording enqueue & 206 media streaming routes', () => {
  it('enqueues validated TurnRequest on typed status and serves 206 Range media bytes', async () => {
    const enqueued: TurnRequest[] = []
    const sampleAudio = Buffer.from('0123456789abcdef', 'utf8')
    const snapshot = {
      code: 'R327',
      mode: 'party' as const,
      locale: 'th' as const,
      stageId: 'classroom-r301',
      phase: 'SHOWTIME' as const,
      seq: 12,
      serverNow: Date.now(),
      phaseEndsAt: Date.now() + 20_000,
      players: [
        { id: 'host-1', seat: 0, role: 'host' as const, displayName: 'โฮสต์', connected: true },
        { id: 'p-1', seat: 1, role: 'defendant' as const, displayName: 'บอส', connected: true },
      ],
      activeDefendantSeat: 1,
      readyPlayerIds: [],
      sabotageRound: 1,
      challengeRound: 1,
      challengeSelections: [{ seat: 1, challengeId: 'speak-fast', autoPicked: false }],
      recordingSeats: [{ seat: 1, status: 'recording' as const }],
      recordingWindow: { id: 12, stage: 'capturing' as const, captureEndsAt: Date.now() + 10_000 },
      believabilityPole: 0,
      sabotageCards: [
        {
          id: 'c1',
          kind: 'must' as const,
          word: 'แฟลชไดรฟ์',
          targetSeat: 1,
          thrownByPlayerId: 'jury-1',
        },
      ],
      scores: [],
      episodeRun: null,
      rules: GameRules.parse(
        JSON.parse(
          readFileSync(
            fileURLToPath(new URL('../../../packages/scenarios/rules.json', import.meta.url)),
            'utf8',
          ),
        ),
      ),
    }

    const store = {
      isPlayerKicked: vi.fn().mockResolvedValue(false),
      getSnapshot: vi.fn().mockResolvedValue(snapshot),
      commitTransition: vi.fn().mockResolvedValue({
        status: 'ok',
        snapshot: { ...snapshot, seq: 13, recordingSeats: [{ seat: 1, status: 'typed' }] },
        event: {
          type: 'recording.status',
          roomCode: 'R327',
          seq: 13,
          serverNow: Date.now(),
          seat: 1,
          status: 'typed',
        },
      }),
      enqueueTurnRequest: vi.fn(async (req: TurnRequest) => {
        enqueued.push(TurnRequest.parse(req))
        return enqueued.length
      }),
      getLocalTtsAudio: vi.fn().mockResolvedValue({ body: sampleAudio, contentType: 'audio/mpeg' }),
      getLocalRecordingClip: vi.fn().mockResolvedValue(null),
      recordingUploads: {},
    } as unknown as RedisRoomStore

    const app = new Hono<{ Variables: { requestId: string } }>()
    app.onError((err, c) =>
      err instanceof AppError
        ? c.json({ error: err.code }, err.status)
        : c.json({ error: 'INTERNAL_ERROR' }, 500),
    )
    registerRecordingRoutes(app, {
      store,
      roomTokenSecret: SECRET,
      localUploadsEnabled: true,
      getHostSession: async () => ({ userId: 'host-1' }),
    })

    const playerToken = signPlayerToken(
      { roomCode: 'R327', playerId: 'p-1', role: 'defendant', seat: 1, exp: Date.now() + 60_000 },
      SECRET,
    )
    const statusRes = await app.request('/api/rooms/R327/recording-status', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${playerToken}`,
        'content-type': 'application/json',
        'x-idempotency-key': 'idem-typed-1',
      },
      body: JSON.stringify({
        recordingId: 12,
        status: 'typed',
        transcript: 'แฟลชไดรฟ์ผมโดนแมวกัดครับ',
      }),
    })
    expect(statusRes.status).toBe(200)
    expect(enqueued).toHaveLength(1)
    expect(enqueued[0]?.turnId).toBe('rec-12-s1')
    expect(enqueued[0]?.mustWords).toEqual(['แฟลชไดรฟ์'])
    expect(enqueued[0]?.challengeId).toBe('speak-fast')

    const tokenRes = await app.request('/api/rooms/R327/media/token?kind=tts&key=s1-rec-12-tts.mp3')
    expect(tokenRes.status).toBe(200)
    const { url } = (await tokenRes.json()) as { url: string }

    const rangeRes = await app.request(url, { headers: { range: 'bytes=0-3' } })
    expect(rangeRes.status).toBe(206)
    expect(rangeRes.headers.get('content-range')).toBe('bytes 0-3/16')
    expect(rangeRes.headers.get('accept-ranges')).toBe('bytes')
    expect(await rangeRes.text()).toBe('0123')
  })
})
