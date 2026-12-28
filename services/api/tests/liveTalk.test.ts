import { createHmac } from 'node:crypto'
import { describe, expect, test } from 'vitest'
import { createApp } from '../src/app.ts'
import {
  buildDmTurnInput,
  createLiveDmDispatcher,
  LIVEKIT_NBF_LEEWAY_SECONDS,
  LruDmQuotaStore,
  MAX_TURNS_PER_WHISPER,
  MAX_WHISPERS_PER_SCENE,
  type RoomSceneContext,
  sanitizeSpokenTextForTts,
  signLiveKitJwt,
} from '../src/domain/liveTalk.ts'
import { signPlayerToken } from '../src/domain/roomToken.ts'
import { parseApiEnv } from '../src/lib/env.ts'
import { createLogger } from '../src/lib/logger.ts'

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
  LIVE_MODE: 'on',
}

/** Data-driven UGC or official scene cast — zero hardcoded character IDs in engine logic. */
const ugcSceneContext: RoomSceneContext = {
  sceneId: 'ugc-mars-cafe-1',
  leadCharacterId: 'captain-nova',
  activeDefendantSeat: 1,
  castById: {
    'chef-zorb': {
      characterId: 'chef-zorb',
      displayName: 'Chef Zorb',
      gossipRisk: false,
      jealousyWeight: 14,
      suspicionBase: 10,
    },
    'astro-blabber': {
      characterId: 'astro-blabber',
      displayName: 'Astro Blabber',
      gossipRisk: true,
      jealousyWeight: 5,
      suspicionBase: 8,
    },
  },
}

function makeApp(opts?: {
  extraEnv?: Record<string, string>
  revokedIds?: Set<string>
  sceneContext?: RoomSceneContext
}) {
  const env = parseApiEnv({ ...baseRawEnv, ...opts?.extraEnv })
  return createApp({
    env,
    logger: createLogger('silent'),
    checkPostgres: async () => ({ ok: true, rttMs: 1 }),
    checkRedis: async () => ({ ok: true, rttMs: 1 }),
    authHandler: async () => Response.json({ session: null }),
    liveTalk: {
      isPlayerRevoked: (_room, playerId) => Boolean(opts?.revokedIds?.has(playerId)),
      resolveSceneContext: () => opts?.sceneContext ?? ugcSceneContext,
    },
  })
}

function makeToken(
  roomCode = 'R327',
  playerId = 'p_def1',
  role: 'defendant' | 'jury' | 'host' = 'defendant',
  seat = 1,
) {
  return signPlayerToken(
    {
      roomCode,
      playerId,
      seat,
      role,
      exp: Math.floor(Date.now() / 1000) + 3600,
    },
    baseRawEnv.ROOM_TOKEN_SECRET,
  )
}

describe('LiveKit HS256 JWT, env validation, & Live Talk routes (#29 AI-04)', () => {
  test('validates all-or-nothing LiveKit env pairing and ws:// scheme', () => {
    expect(() => parseApiEnv({ ...baseRawEnv, LIVEKIT_URL: 'wss://demo.livekit.cloud' })).toThrow()
    expect(() =>
      parseApiEnv({
        ...baseRawEnv,
        LIVEKIT_URL: 'https://bad-scheme.livekit.cloud',
        LIVEKIT_API_KEY: 'k',
        LIVEKIT_API_SECRET: 's',
      }),
    ).toThrow()
  })

  test('signs HS256 LiveKit JWT with clock-skew nbf, jti, and least-privilege canPublishData', () => {
    const token = signLiveKitJwt({
      apiKey: 'API_TEST_KEY',
      apiSecret: 'SUPER_SECRET_KEY_123',
      roomName: 'ep-room-r327',
      identity: 'R327:p_jury1',
      name: 'Juror',
      canPublish: false,
      nowSec: 1700000000,
      ttlSec: 300,
    })

    const parts = token.split('.')
    expect(parts).toHaveLength(3)
    const [headerB64, payloadB64, sigB64] = parts
    const expectedSig = createHmac('sha256', 'SUPER_SECRET_KEY_123')
      .update(`${headerB64}.${payloadB64}`)
      .digest('base64url')
    expect(sigB64).toBe(expectedSig)

    const payload = JSON.parse(Buffer.from(payloadB64 ?? '', 'base64url').toString('utf8')) as {
      iss: string
      sub: string
      jti: string
      nbf: number
      exp: number
      video: { roomJoin: boolean; room: string; canPublish: boolean; canPublishData: boolean }
    }
    expect(payload.iss).toBe('API_TEST_KEY')
    expect(payload.jti).toBe('R327:p_jury1')
    expect(payload.nbf).toBe(1700000000 - LIVEKIT_NBF_LEEWAY_SECONDS)
    expect(payload.exp).toBe(1700000300)
    expect(payload.video).toMatchObject({
      roomJoin: true,
      room: 'ep-room-r327',
      canPublish: false,
      canPublishData: false,
    })
  })

  test('POST /api/rooms/:code/livekit-token enforces LIVE_MODE, revocation, and activeDefendantSeat', async () => {
    const disabledApp = makeApp({ extraEnv: { LIVE_MODE: 'off' } })
    const blocked = await disabledApp.request('/api/rooms/R327/livekit-token', {
      method: 'POST',
      headers: {
        origin: 'http://localhost:5173',
        authorization: `Bearer ${makeToken('R327')}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ displayName: 'Boss', canPublishAudio: true }),
    })
    expect(blocked.status).toBe(403)

    const app = makeApp({
      extraEnv: {
        LIVEKIT_URL: 'wss://demo.livekit.cloud',
        LIVEKIT_API_KEY: 'lk_key',
        LIVEKIT_API_SECRET: 'lk_secret',
      },
      revokedIds: new Set(['p_kicked']),
    })

    // Revoked player gets 401
    const kickedRes = await app.request('/api/rooms/R327/livekit-token', {
      method: 'POST',
      headers: {
        origin: 'http://localhost:5173',
        authorization: `Bearer ${makeToken('R327', 'p_kicked', 'defendant', 1)}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ displayName: 'Troll', canPublishAudio: true }),
    })
    expect(kickedRes.status).toBe(401)

    // Non-active defendant seat (seat 2 while activeDefendantSeat=1) cannot publish audio
    const waitingDefRes = await app.request('/api/rooms/R327/livekit-token', {
      method: 'POST',
      headers: {
        origin: 'http://localhost:5173',
        authorization: `Bearer ${makeToken('R327', 'p_def2', 'defendant', 2)}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ displayName: 'SeatTwo', canPublishAudio: true }),
    })
    expect(waitingDefRes.status).toBe(200)
    expect(((await waitingDefRes.json()) as { canPublish: boolean }).canPublish).toBe(false)

    // Active defendant (seat 1) gets canPublish: true
    const activeDefRes = await app.request('/api/rooms/R327/livekit-token', {
      method: 'POST',
      headers: {
        origin: 'http://localhost:5173',
        authorization: `Bearer ${makeToken('R327', 'p_def1', 'defendant', 1)}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ displayName: 'SeatOne', canPublishAudio: true }),
    })
    expect(activeDefRes.status).toBe(200)
    expect(((await activeDefRes.json()) as { canPublish: boolean }).canPublish).toBe(true)
  })
})

describe('Data-driven In-Game Phone DM & LRU Quota (#29 AI-04)', () => {
  test('uses server-authoritative UGC cast traits, blocks self-whisper/sceneId spoofing, and returns real reply', async () => {
    const app = makeApp()
    const token = makeToken('R327', 'p_def1', 'defendant', 1)

    const sendDm = (body: Record<string, unknown>, bearer = token) =>
      app.request('/api/rooms/R327/dm', {
        method: 'POST',
        headers: {
          origin: 'http://localhost:5173',
          authorization: `Bearer ${bearer}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify(body),
      })

    // Self-whisper to leadCharacterId blocked (400)
    const selfWhisper = await sendDm({
      targetCharacterId: 'captain-nova',
      senderDisplayName: 'Pilot',
      message: 'Secret to myself',
    })
    expect(selfWhisper.status).toBe(400)

    // Control chars in senderDisplayName blocked (400)
    const badName = await sendDm({
      targetCharacterId: 'chef-zorb',
      senderDisplayName: 'Pilot\u0007Bad',
      message: 'Help me out',
    })
    expect(badName.status).toBe(400)

    // Whisper #1 to UGC character 'chef-zorb' (custom jealousyWeight: 14, not hardcoded!)
    const r1 = await sendDm({
      sceneId: 'spoofed-scene-1',
      targetCharacterId: 'chef-zorb',
      senderDisplayName: 'Pilot',
      message: 'Cover my alibi for the reactor leak!',
      requestVoiceNote: true,
    })
    expect(r1.status).toBe(200)
    const b1 = (await r1.json()) as {
      turnId: string
      sceneId: string
      witnessedBy: string[]
      whispersRemaining: number
      replyText: string | null
      persisted: boolean
      observableEvent: {
        audienceCharacterId: string
        signalText: string
        jealousyDelta: number
        gossipLeakTriggered: boolean
      }
    }
    expect(b1.sceneId).toBe('ugc-mars-cafe-1') // Server-authoritative!
    expect(b1.witnessedBy).toEqual(['chef-zorb'])
    expect(b1.replyText).toContain('Chef Zorb')
    expect(b1.persisted).toBe(true)
    expect(b1.observableEvent.audienceCharacterId).toBe('captain-nova')
    expect(b1.observableEvent.signalText).not.toContain('reactor leak')
    expect(b1.observableEvent.jealousyDelta).toBe(14)

    // Turn 2 with a different spoofed sceneId STILL hits same authoritative scene quota!
    const r2 = await sendDm({
      sceneId: 'spoofed-scene-2',
      targetCharacterId: 'chef-zorb',
      senderDisplayName: 'Pilot',
      message: 'Thanks Chef!',
    })
    expect(r2.status).toBe(200)
    expect(((await r2.json()) as { unlockedCardTitle: string | null }).unlockedCardTitle).toContain(
      'Chef Zorb',
    )

    // Free text DM unlocked: Turn 3 succeeds cleanly without anti-fun hard-lock
    const r3 = await sendDm({
      sceneId: 'spoofed-scene-3',
      targetCharacterId: 'chef-zorb',
      senderDisplayName: 'Pilot',
      message: 'One more!',
    })
    expect(r3.status).toBe(200)

    // Whisper #2 to data-driven gossipRisk character 'astro-blabber' triggers leak on turn 2
    expect(
      (
        await sendDm({
          targetCharacterId: 'astro-blabber',
          senderDisplayName: 'Pilot',
          message: 'Dont tell Captain Nova',
        })
      ).status,
    ).toBe(200)
    const g2 = await sendDm({
      targetCharacterId: 'astro-blabber',
      senderDisplayName: 'Pilot',
      message: 'Promise?',
    })
    expect(g2.status).toBe(200)
    const gb2 = (await g2.json()) as {
      whispersRemaining: number
      observableEvent: { gossipLeakTriggered: boolean; gossipLeakLine: string | null }
    }
    expect(gb2.whispersRemaining).toBe(MAX_WHISPERS_PER_SCENE - 2)
    expect(gb2.observableEvent.gossipLeakTriggered).toBe(true)
    expect(gb2.observableEvent.gossipLeakLine).toContain('Astro Blabber')
  })

  test('LruDmQuotaStore refreshes recency on access so active entries are not evicted first', () => {
    const store = new LruDmQuotaStore(2, { maxWhispers: 2, maxTurnsPerWhisper: 2 })
    expect(store.consume('k1', 'a').allowed).toBe(true)
    expect(store.consume('k2', 'a').allowed).toBe(true)
    // Touch k1 so k2 becomes least-recently-used
    expect(store.consume('k1', 'a').turnsUsedForTarget).toBe(2)
    // Insert k3 -> evicts k2 (NOT k1!)
    expect(store.consume('k3', 'a').allowed).toBe(true)
    // k1 is still at max turns -> blocked
    expect(store.consume('k1', 'a').allowed).toBe(false)
    expect(MAX_WHISPERS_PER_SCENE).toBe(10)
    expect(MAX_TURNS_PER_WHISPER).toBe(30)
  })

  test('sanitizeSpokenTextForTts strips non-spoken symbols and createLiveDmDispatcher wires Gemini/OpenRouter + Soniox whisper', async () => {
    expect(
      sanitizeSpokenTextForTts('(กระซิบ) **โอเคเลย** 😂 ดูที่ https://x.co #ลับ <tag> [evil] `code`'),
    ).toBe('โอเคเลย ดูที่ ลับ code')

    const seenUrls: string[] = []
    const seenModels: string[] = []
    let ttsBody: Record<string, unknown> | null = null
    const dispatcher = createLiveDmDispatcher({
      llmMode: 'auto',
      geminiApiKey: 'gm-test',
      openrouterApiKey: 'or-test',
      voiceMode: 'soniox',
      sonioxApiKey: 'sx-test',
      fetchFn: async (input, init) => {
        const url = String(input)
        seenUrls.push(url)
        if (url.includes('openrouter.ai')) {
          const parsedBody = JSON.parse(String(init?.body ?? '{}')) as { model?: string }
          if (parsedBody.model) seenModels.push(parsedBody.model)
          if (parsedBody.model === 'google/gemini-3.1-flash-lite') {
            return new Response('rate limited', { status: 429 })
          }
          return Response.json({
            choices: [{ message: { content: '**ชู่ว์!** เดี๋ยวช่วยเตี๊ยมให้นะ 😂' } }],
          })
        }
        ttsBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>
        return new Response(new Uint8Array([0x49, 0x44, 0x33]), {
          status: 200,
          headers: { 'content-type': 'audio/mpeg' },
        })
      },
    })

    const input = buildDmTurnInput({
      roomCode: 'R327',
      playerId: 'p_1',
      sceneContext: ugcSceneContext,
      req: {
        targetCharacterId: 'chef-zorb',
        senderDisplayName: 'Pilot',
        message: 'ช่วยยืนยันให้หน่อย!',
        requestVoiceNote: true,
      },
      whispersRemaining: 1,
      turnsUsedForTarget: 1,
    })

    const res = await dispatcher(input)
    // Primary OpenRouter failed -> failed over to Paid Cross-Vendor OpenRouter (Claude Haiku 5.5) without needing Google free key!
    expect(seenModels).toEqual(['google/gemini-3.1-flash-lite', 'anthropic/claude-haiku-5.5'])
    expect(seenUrls.some((u) => u.includes('generativelanguage.googleapis.com'))).toBe(false)
    expect(seenUrls.some((u) => u.includes('tts-rt.soniox.com/tts'))).toBe(true)
    expect(ttsBody).toMatchObject({ model: 'tts-rt-v2', language: 'th' })
    expect(res.replyText).toBe('ชู่ว์! เดี๋ยวช่วยเตี๊ยมให้นะ')
    expect(res.voiceNoteAudioUrl).toMatch(/^data:audio\/mpeg;base64,/)
  })
})
