import { describe, expect, it, vi } from 'vitest'
import { CLONED_VOICES_SCHEMA_SQL, InMemoryClonedVoiceStore } from '../src/adapters/clonedVoices.ts'
import { createApp } from '../src/app.ts'
import { InMemoryWalletStore } from '../src/domain/billing.ts'
import { extractSonioxModelStatus, normalizeCloneAudioMime } from '../src/domain/voiceClone.ts'
import { parseApiEnv } from '../src/lib/env.ts'
import { createLogger } from '../src/lib/logger.ts'

const FAKE_AUDIO_BYTES = new Uint8Array(8_192).fill(7)

function makeTestApp(opts?: {
  voiceMode?: 'mock' | 'soniox'
  sonioxApiKey?: string
  userId?: string | null
  fetchFn?: typeof fetch
  walletStore?: InMemoryWalletStore
  clonedVoiceStore?: InMemoryClonedVoiceStore
}) {
  const walletStore = opts?.walletStore ?? new InMemoryWalletStore()
  const clonedVoiceStore = opts?.clonedVoiceStore ?? new InMemoryClonedVoiceStore()
  const env = parseApiEnv({
    NODE_ENV: 'test',
    DATABASE_URL: 'postgres://localhost:5432/test',
    REDIS_URL: 'redis://localhost:6379',
    BETTER_AUTH_SECRET: 'test-auth-secret-32-chars-minimum-x',
    BETTER_AUTH_URL: 'http://localhost:3001',
    APP_ORIGIN: 'http://localhost:5173',
    ROOM_TOKEN_SECRET: 'voice-clone-test-secret-key-32-chars',
    LLM_MODE: 'mock',
    VOICE_MODE: opts?.voiceMode ?? 'soniox',
    SONIOX_API_KEY: opts?.sonioxApiKey ?? 'test_soniox_key',
  })
  let currentUserId = opts?.userId === undefined ? 'user-alice' : opts.userId
  const app = createApp({
    env,
    logger: createLogger('silent'),
    checkPostgres: async () => ({ ok: true, rttMs: 1 }),
    checkRedis: async () => ({ ok: true, rttMs: 1 }),
    authHandler: async () => new Response('ok'),
    fetchFn: opts?.fetchFn,
    billing: {
      walletStore,
      getAuthUserId: async () => currentUserId,
    },
    voiceClone: {
      clonedVoiceStore,
      walletStore,
      getAuthUserId: async () => currentUserId,
    },
  })
  return {
    app,
    walletStore,
    clonedVoiceStore,
    setUserId: (id: string | null) => {
      currentUserId = id
    },
  }
}

function buildCloneForm(overrides?: {
  name?: string
  consent?: string
  bytes?: Uint8Array
  type?: string
}): FormData {
  const form = new FormData()
  form.set('name', overrides?.name ?? 'เสียงต้นฉบับของฉัน')
  form.set('consentConfirmed', overrides?.consent ?? 'true')
  const data = overrides?.bytes ?? FAKE_AUDIO_BYTES
  const copy = new Uint8Array(data.byteLength)
  copy.set(data)
  form.set('file', new Blob([copy], { type: overrides?.type ?? 'audio/wav' }), 'sample.wav')
  return form
}

describe('Soniox Voice Cloning domain & routes', () => {
  it('validates schema, MIME types, and Soniox model readiness statuses', () => {
    expect(CLONED_VOICES_SCHEMA_SQL).toContain('CREATE TABLE IF NOT EXISTS cloned_voices')
    expect(normalizeCloneAudioMime('audio/webm; codecs=opus')).toBe('audio/webm;codecs=opus')
    expect(normalizeCloneAudioMime('audio/wav')).toBe('audio/wav')
    expect(normalizeCloneAudioMime('application/pdf')).toBeNull()

    expect(extractSonioxModelStatus([{ model: 'tts-rt-v2', status: 'ready' }])).toEqual({
      status: 'ready',
      errorMessage: null,
    })

    expect(
      extractSonioxModelStatus([
        { model: 'tts-rt-v2', status: 'failed', error_type: 'voice_audio_too_long' },
      ]),
    ).toEqual({ status: 'failed', errorMessage: 'voice_audio_too_long' })
  })

  it('rejects cloning with 503 without charging coins when Soniox is unconfigured', async () => {
    const { app, walletStore } = makeTestApp({ voiceMode: 'mock', sonioxApiKey: '' })
    const res = await app.request('/api/voices/clone', {
      method: 'POST',
      body: buildCloneForm(),
    })
    expect(res.status).toBe(503)
    const wallet = await walletStore.getOrInitWallet('user-alice')
    expect(wallet.totalBalance).toBe(30)
  })

  it('enforces explicit consent gate, file validation, and 50-coin balance check', async () => {
    const { app } = makeTestApp()

    const noConsent = await app.request('/api/voices/clone', {
      method: 'POST',
      body: buildCloneForm({ consent: 'false' }),
    })
    expect(noConsent.status).toBe(400)

    const tooShort = await app.request('/api/voices/clone', {
      method: 'POST',
      body: buildCloneForm({ bytes: new Uint8Array(512) }),
    })
    expect(tooShort.status).toBe(400)

    // Wallet starts with 30 welcome coins (< 50 required) -> expect 402
    const poor = await app.request('/api/voices/clone', {
      method: 'POST',
      body: buildCloneForm(),
    })
    expect(poor.status).toBe(402)
    const poorBody = (await poor.json()) as { requiredCoins: number }
    expect(poorBody.requiredCoins).toBe(50)
  })

  it('clones via Soniox, debits 50 coins, polls ready status, previews, enforces ownership, and deletes', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      const method = init?.method ?? 'GET'
      if (url === 'https://api.soniox.com/v1/voices' && method === 'POST') {
        return new Response(
          JSON.stringify({
            id: 'soniox-voice-uuid-1',
            name: 'เสียงต้นฉบับของฉัน',
            models: [{ model: 'tts-rt-v2', status: 'processing' }],
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url === 'https://api.soniox.com/v1/voices/soniox-voice-uuid-1' && method === 'GET') {
        return new Response(
          JSON.stringify({
            id: 'soniox-voice-uuid-1',
            name: 'เสียงต้นฉบับของฉัน',
            models: [{ model: 'tts-rt-v2', status: 'ready' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url === 'https://tts-rt.soniox.com/tts' && method === 'POST') {
        return new Response(new Uint8Array([0x49, 0x44, 0x33, 0x03]), {
          status: 200,
          headers: { 'Content-Type': 'audio/mpeg' },
        })
      }
      if (url === 'https://api.soniox.com/v1/voices/soniox-voice-uuid-1' && method === 'DELETE') {
        return new Response(null, { status: 204 })
      }
      return new Response('unexpected', { status: 500 })
    })

    const { app, walletStore, setUserId } = makeTestApp({
      fetchFn: fetchMock as unknown as typeof fetch,
    })
    await walletStore.creditCoins({
      userId: 'user-alice',
      paidDelta: 70,
      reason: 'test:topup',
      idempotencyKey: 'topup-clone-1',
    })

    const createRes = await app.request('/api/voices/clone', {
      method: 'POST',
      headers: { 'X-Idempotency-Key': 'clone-req-001' },
      body: buildCloneForm(),
    })
    expect(createRes.status).toBe(201)
    const created = (await createRes.json()) as {
      voice: { voiceId: string; name: string; status: string }
      spent: number
      wallet: { totalBalance: number }
    }
    expect(created.voice.voiceId).toBe('soniox-voice-uuid-1')
    expect(created.voice.status).toBe('processing')
    expect(created.voice.name).toBe('เสียงต้นฉบับของฉัน')
    // Two people may both call theirs "my voice", so the name does not leave our table.
    const sent = fetchMock.mock.calls[0]?.[1]?.body as FormData
    expect(sent.get('name')).toMatch(/^voice-/)
    expect(created.spent).toBe(50)
    expect(created.wallet.totalBalance).toBe(50)

    // Preview while still processing -> 409
    const earlyPreview = await app.request('/api/voices/cloned/soniox-voice-uuid-1/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'สวัสดีครับ' }),
    })
    expect(earlyPreview.status).toBe(409)

    // Poll status -> transitions to ready
    const pollRes = await app.request('/api/voices/cloned/soniox-voice-uuid-1')
    expect(pollRes.status).toBe(200)
    const polled = (await pollRes.json()) as { voice: { status: string } }
    expect(polled.voice.status).toBe('ready')

    // Sandbox preview now succeeds
    const previewRes = await app.request('/api/voices/cloned/soniox-voice-uuid-1/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'สวัสดีครับ นี่คือเสียงโคลน', audioTag: '[playful]' }),
    })
    expect(previewRes.status).toBe(200)
    const preview = (await previewRes.json()) as { audioUrl: string }
    expect(preview.audioUrl.startsWith('data:audio/mpeg;base64,')).toBe(true)

    // Another user cannot read or delete Alice's cloned voice
    setUserId('user-bob')
    const bobRead = await app.request('/api/voices/cloned/soniox-voice-uuid-1')
    expect(bobRead.status).toBe(404)
    const bobDelete = await app.request('/api/voices/cloned/soniox-voice-uuid-1', {
      method: 'DELETE',
    })
    expect(bobDelete.status).toBe(404)

    // Alice deletes cleanly
    setUserId('user-alice')
    const delRes = await app.request('/api/voices/cloned/soniox-voice-uuid-1', {
      method: 'DELETE',
    })
    expect(delRes.status).toBe(200)
    const listAfter = await app.request('/api/voices/cloned')
    const listBody = (await listAfter.json()) as { voices: unknown[] }
    expect(listBody.voices).toEqual([])
  })

  it('automatically refunds the exact paid/promo split if Soniox upload fails', async () => {
    const fetchMock = vi.fn(async () => {
      return new Response(JSON.stringify({ error: 'voice_audio_too_long' }), { status: 400 })
    }) as unknown as typeof fetch

    const { app, walletStore } = makeTestApp({ fetchFn: fetchMock })
    await walletStore.creditCoins({
      userId: 'user-alice',
      paidDelta: 70,
      reason: 'test:topup',
      idempotencyKey: 'topup-clone-fail-1',
    })
    const res = await app.request('/api/voices/clone', {
      method: 'POST',
      headers: { 'X-Idempotency-Key': 'clone-fail-001' },
      body: buildCloneForm(),
    })
    expect(res.status).toBe(400)
    const body = (await res.json()) as {
      error: string
      refunded: boolean
      wallet: { promoBalance: number; paidBalance: number; totalBalance: number }
    }
    expect(body.error).toBe('VOICE_AUDIO_TOO_LONG')
    expect(body.refunded).toBe(true)
    expect(body.wallet.promoBalance).toBe(30)
    expect(body.wallet.paidBalance).toBe(70)
    expect(body.wallet.totalBalance).toBe(100)

    const persisted = await walletStore.getOrInitWallet('user-alice')
    expect(persisted.promoBalance).toBe(30)
    expect(persisted.paidBalance).toBe(70)
  })

  it('blocks X-Idempotency-Key replay with 409 (no free second clone and no bogus refund)', async () => {
    let sonioxCalls = 0
    let shouldFail = false
    const fetchMock = vi.fn(async () => {
      sonioxCalls += 1
      if (shouldFail) {
        return new Response(JSON.stringify({ error: 'voice_audio_too_long' }), { status: 400 })
      }
      return new Response(
        JSON.stringify({
          id: `soniox-voice-${sonioxCalls}`,
          name: 'Voice',
          models: [{ model: 'tts-rt-v2', status: 'ready' }],
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      )
    }) as unknown as typeof fetch

    const { app, walletStore } = makeTestApp({ fetchFn: fetchMock })
    await walletStore.creditCoins({
      userId: 'user-alice',
      paidDelta: 70,
      reason: 'test:topup',
      idempotencyKey: 'topup-clone-replay-1',
    })

    // 1st clone pays 50 coins -> balance 100 -> 50
    const first = await app.request('/api/voices/clone', {
      method: 'POST',
      headers: { 'X-Idempotency-Key': 'replay-attack-key-1' },
      body: buildCloneForm({ name: 'Voice 1' }),
    })
    expect(first.status).toBe(201)
    expect(sonioxCalls).toBe(1)
    expect((await walletStore.getOrInitWallet('user-alice')).totalBalance).toBe(50)

    // Replay same key (even with failing audio!) -> 409 immediately, NO Soniox call, NO +50 refund!
    shouldFail = true
    const replay = await app.request('/api/voices/clone', {
      method: 'POST',
      headers: { 'X-Idempotency-Key': 'replay-attack-key-1' },
      body: buildCloneForm({ name: 'Voice 2' }),
    })
    expect(replay.status).toBe(409)
    expect(sonioxCalls).toBe(1)
    expect((await walletStore.getOrInitWallet('user-alice')).totalBalance).toBe(50)
  })
})
