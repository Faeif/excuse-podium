import { generateKeyPairSync } from 'node:crypto'
import { beforeEach, describe, expect, test } from 'vitest'
import { createApp } from './app.ts'
import { signPlayerToken, verifyPlayerToken } from './domain/roomToken.ts'
import {
  buildGcsV4SignedUrl,
  resetVoiceListCache,
  SlidingWindowLimiter,
  sanitizeContextTerms,
} from './domain/voice.ts'
import { parseApiEnv } from './lib/env.ts'
import { createLogger } from './lib/logger.ts'

const baseRawEnv = {
  NODE_ENV: 'test',
  APP_ORIGIN: 'http://localhost:5173',
  BETTER_AUTH_URL: 'http://localhost:5173',
  BETTER_AUTH_SECRET: 'a'.repeat(32),
  ROOM_TOKEN_SECRET: 'b'.repeat(32),
  DATABASE_URL: 'postgres://ep:ep@127.0.0.1:5432/ep',
  REDIS_URL: 'redis://127.0.0.1:6379',
  LLM_MODE: 'mock',
  VOICE_MODE: 'mock',
}

function makeApp(overrides?: { extraEnv?: Record<string, string>; fetchFn?: typeof fetch }) {
  const env = parseApiEnv({ ...baseRawEnv, ...overrides?.extraEnv })
  return createApp({
    env,
    logger: createLogger('silent'),
    checkPostgres: async () => ({ ok: true, rttMs: 1 }),
    checkRedis: async () => ({ ok: true, rttMs: 1 }),
    authHandler: async () => Response.json({ session: null }),
    fetchFn: overrides?.fetchFn,
  })
}

function makeToken(
  roomCode = 'R327',
  playerId = 'p_def1',
  role: 'defendant' | 'jury' | 'host' = 'defendant',
  seat = 1,
  ttlSec = 3600,
) {
  return signPlayerToken(
    {
      roomCode,
      playerId,
      seat,
      role,
      exp: Math.floor(Date.now() / 1000) + ttlSec,
    },
    baseRawEnv.ROOM_TOKEN_SECRET,
  )
}

beforeEach(() => {
  resetVoiceListCache()
})

describe('Room player HMAC tokens & env validation', () => {
  test('verifies valid token, rejects tampered/expired tokens, and rejects partial GCS config', () => {
    const secret = baseRawEnv.ROOM_TOKEN_SECRET
    const token = makeToken('R327', 'p_1', 'defendant', 1, 60)
    expect(verifyPlayerToken(token, secret)?.playerId).toBe('p_1')
    expect(verifyPlayerToken(`${token}x`, secret)).toBeNull()
    expect(verifyPlayerToken(makeToken('R327', 'p_1', 'defendant', 1, -10), secret)).toBeNull()

    expect(() => parseApiEnv({ ...baseRawEnv, GCS_AUDIO_BUCKET: 'only-bucket' })).toThrow()
    expect(() => parseApiEnv({ ...baseRawEnv, VOICE_MODE: 'soniox' })).toThrow()
  })
})

describe('Voice capture routes (#25 AI-02)', () => {
  test('POST /api/rooms/:code/stt-token enforces role, malformed JSON, stageId vocab, and rate limit', async () => {
    const app = makeApp()

    const juryDenied = await app.request('/api/rooms/R327/stt-token', {
      method: 'POST',
      headers: {
        origin: 'http://localhost:5173',
        authorization: `Bearer ${makeToken('R327', 'p_jury1', 'jury', 4)}`,
        'content-type': 'application/json',
      },
      body: '{}',
    })
    expect(juryDenied.status).toBe(403)

    const badJson = await app.request('/api/rooms/R327/stt-token', {
      method: 'POST',
      headers: {
        origin: 'http://localhost:5173',
        authorization: `Bearer ${makeToken('R327')}`,
        'content-type': 'application/json',
      },
      body: '{not-valid-json',
    })
    expect(badJson.status).toBe(400)

    const ok = await app.request('/api/rooms/R327/stt-token', {
      method: 'POST',
      headers: {
        origin: 'http://localhost:5173',
        authorization: `Bearer ${makeToken('R327', 'p_def2', 'defendant', 2)}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        stageId: 'classroom-r301',
        languageHints: ['th', 'en'],
        contextTerms: ['custom-term'],
      }),
    })
    expect(ok.status).toBe(200)
    const body = (await ok.json()) as {
      expiresInSeconds: number
      sttConfig: { context: { terms: string[] } }
    }
    expect(body.expiresInSeconds).toBe(60)
    expect(body.sttConfig.context.terms).toContain('custom-term')
    expect(body.sttConfig.context.terms).toContain('แฟลชไดรฟ์')
    expect(body.sttConfig.context.terms).toContain('flash drive')
    expect(body.sttConfig.context.terms).toContain('Proxmox')
  })

  test('POST /api/rooms/:code/stt-token sends client_reference_id & single_use in soniox mode', async () => {
    let capturedBody: Record<string, unknown> = {}
    const fakeFetch: typeof fetch = async (_input, init) => {
      capturedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>
      return Response.json({ api_key: 'soniox_temp_live_xyz' })
    }
    const app = makeApp({
      extraEnv: { VOICE_MODE: 'soniox', SONIOX_API_KEY: 'sk-soniox-master-secret' },
      fetchFn: fakeFetch,
    })

    const res = await app.request('/api/rooms/R327/stt-token', {
      method: 'POST',
      headers: {
        origin: 'http://localhost:5173',
        authorization: `Bearer ${makeToken('R327', 'p_def2', 'defendant', 2)}`,
        'content-type': 'application/json',
      },
      body: '',
    })
    expect(res.status).toBe(200)
    expect(capturedBody).toMatchObject({
      usage_type: 'transcribe_websocket',
      expires_in_seconds: 60,
      single_use: true,
      client_reference_id: 'R327:2',
    })
  })

  test('POST /api/rooms/:code/upload-url scopes key to seat, enforces 1MB + x-goog-content-length-range, and rejects traversal', async () => {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
    const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()

    const app = makeApp({
      extraEnv: {
        GCS_AUDIO_BUCKET: 'ep-audio-test',
        GCS_SIGNER_EMAIL: 'sa-ep-api@test.iam.gserviceaccount.com',
        GCS_SIGNER_PRIVATE_KEY: pem,
      },
    })

    const over1Mb = await app.request('/api/rooms/R327/upload-url', {
      method: 'POST',
      headers: {
        origin: 'http://localhost:5173',
        authorization: `Bearer ${makeToken('R327', 'p_def1', 'defendant', 1)}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        turnId: 'turn_001',
        contentType: 'audio/mp4',
        sizeBytes: 1_048_577,
      }),
    })
    expect(over1Mb.status).toBe(400)

    const ok = await app.request('/api/rooms/R327/upload-url', {
      method: 'POST',
      headers: {
        origin: 'http://localhost:5173',
        authorization: `Bearer ${makeToken('R327', 'p_def2', 'defendant', 2)}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        turnId: 'turn_001',
        contentType: 'audio/webm;codecs=opus',
        sizeBytes: 145_000,
      }),
    })
    expect(ok.status).toBe(200)
    const plan = (await ok.json()) as {
      storageMode: string
      objectKey: string
      putUrl: string
      headers: Record<string, string>
      expiresInSeconds: number
    }
    expect(plan.storageMode).toBe('gcs-v4')
    expect(plan.objectKey).toBe('rooms/R327/s2-turn_001.webm')
    expect(plan.expiresInSeconds).toBe(60)
    expect(plan.headers['x-goog-content-length-range']).toBe('0,1048576')
    expect(plan.putUrl).toContain('x-goog-content-length-range')
    expect('getUrl' in plan).toBe(false)

    expect(() =>
      buildGcsV4SignedUrl({
        method: 'GET',
        bucket: 'b',
        objectKey: 'rooms/../secret.webm',
        signerEmail: 'sa@test.iam.gserviceaccount.com',
        privateKeyPem: pem,
        expiresSeconds: 60,
      }),
    ).toThrow()

    expect(sanitizeContextTerms(['  hello\nworld ', '\u200b', 'HELLO WORLD'])).toEqual([
      'hello world',
    ])

    const limiter = new SlidingWindowLimiter(1, 1000, 2)
    expect(limiter.allow('k1', 100)).toBe(true)
    expect(limiter.allow('k2', 100)).toBe(true)
    expect(limiter.allow('k3', 100)).toBe(true)
    expect(limiter.allow('k3', 100)).toBe(false)
  })

  test('GET /api/voices merges 200-voice tts-rt-v2 catalog + ready cloned voices, filters, and caches 60s', async () => {
    let fetchCalls = 0
    const app = makeApp({
      extraEnv: { VOICE_MODE: 'soniox', SONIOX_API_KEY: 'sk-master-secret' },
      fetchFn: async (input) => {
        fetchCalls += 1
        const url = String(input)
        if (url.includes('/v1/tts-models')) {
          return Response.json({
            models: [
              {
                id: 'tts-rt-v2',
                voices: [
                  { id: 'Daniel', gender: 'male', description: 'British baritone' },
                  { id: 'Kenji', gender: 'male', description: 'Japanese narrator' },
                  { id: 'Sakura', gender: 'female', description: 'Gentle Japanese female' },
                  { id: 'Rohan', gender: 'male', description: 'Excluded accent voice' },
                ],
              },
            ],
          })
        }
        return Response.json({
          voices: [
            { id: 'uuid-ready', name: 'เสียงใต้เพื่อนบีม', models: [{ status: 'ready' }] },
            { id: 'uuid-pending', name: 'กำลังประมวลผล', models: [{ status: 'not_computed' }] },
          ],
        })
      },
    })

    const res1 = await app.request('/api/voices')
    expect(res1.status).toBe(200)
    const body1 = (await res1.json()) as { voices: Array<{ id: string; voiceId: string }> }
    expect(body1.voices.some((v) => v.id === 'cloned-uuid-ready')).toBe(true)
    expect(body1.voices.some((v) => v.id === 'cloned-uuid-pending')).toBe(false)
    expect(body1.voices.some((v) => v.voiceId === 'Kenji')).toBe(true)
    expect(body1.voices.some((v) => v.voiceId === 'Sakura')).toBe(true)
    expect(body1.voices.some((v) => v.voiceId === 'Rohan')).toBe(false)
    // Curated Daniel is not duplicated
    expect(body1.voices.filter((v) => v.voiceId === 'Daniel')).toHaveLength(1)

    const res2 = await app.request('/api/voices?gender=female&q=sakura')
    expect(res2.status).toBe(200)
    const body2 = (await res2.json()) as { voices: Array<{ voiceId: string }> }
    expect(body2.voices.map((v) => v.voiceId)).toEqual(['Sakura'])
    expect(fetchCalls).toBe(2)
  })
})
