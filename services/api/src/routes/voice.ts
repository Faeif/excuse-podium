import { RoomCode } from '@ep/contracts'
import type { Hono } from 'hono'
import {
  enforceLimit,
  InMemoryRateLimiterStore,
  type RateLimiterStore,
} from '../adapters/distributedLimits.ts'
import { extractBearerToken, verifyPlayerToken } from '../domain/roomToken.ts'
import {
  createAudioUploadPlanAsync,
  listAvailableVoices,
  mintSonioxTempKey,
  type SlidingWindowLimiter,
  SttTokenRequest,
  UploadUrlRequest,
} from '../domain/voice.ts'
import type { ApiEnv } from '../lib/env.ts'
import { AppError } from '../lib/errors.ts'

export type VoiceRouteDeps = {
  env: ApiEnv
  fetchFn?: typeof fetch
  sttLimiter?: SlidingWindowLimiter
  uploadLimiter?: SlidingWindowLimiter
  rateLimiter?: RateLimiterStore | undefined
  isPlayerRevoked?: (roomCode: string, playerId: string) => Promise<boolean> | boolean
}

async function requireSpeakerPlayer(
  authHeader: string | undefined,
  roomCodeRaw: string,
  secret: string,
  isPlayerRevoked?: VoiceRouteDeps['isPlayerRevoked'],
) {
  const parsedCode = RoomCode.safeParse(roomCodeRaw.toUpperCase())
  if (!parsedCode.success) {
    throw new AppError(400, 'ROOM_NOT_FOUND')
  }
  const token = extractBearerToken(authHeader)
  if (!token) {
    throw new AppError(401, 'INVALID_ROOM_TOKEN')
  }
  const claims = verifyPlayerToken(token, secret)
  if (!claims || claims.roomCode !== parsedCode.data) {
    throw new AppError(401, 'INVALID_ROOM_TOKEN')
  }
  if (claims.role !== 'defendant' && claims.role !== 'host') {
    throw new AppError(403, 'FORBIDDEN')
  }
  if (isPlayerRevoked && (await isPlayerRevoked(claims.roomCode, claims.playerId))) {
    throw new AppError(401, 'INVALID_ROOM_TOKEN')
  }
  return claims
}

async function parseJsonObjectOrEmpty(req: Request, allowEmpty: boolean): Promise<unknown> {
  const text = (await req.text()).trim()
  if (text === '') {
    if (allowEmpty) return {}
    throw new AppError(400, 'BAD_REQUEST')
  }
  try {
    return JSON.parse(text) as unknown
  } catch {
    throw new AppError(400, 'BAD_REQUEST')
  }
}

export function registerVoiceRoutes<T extends { Variables: { requestId: string } }>(
  app: Hono<T>,
  deps: VoiceRouteDeps,
) {
  const rateLimiter = deps.rateLimiter ?? new InMemoryRateLimiterStore()

  app.get('/api/voices', async (c) => {
    const genderRaw = c.req.query('gender')
    const sourceRaw = c.req.query('source')
    const voices = await listAvailableVoices({
      voiceMode: deps.env.VOICE_MODE,
      sonioxApiKey: deps.env.SONIOX_API_KEY,
      gender: genderRaw === 'male' || genderRaw === 'female' ? genderRaw : undefined,
      source: sourceRaw === 'builtin' || sourceRaw === 'cloned' ? sourceRaw : undefined,
      query: c.req.query('q'),
      fetchFn: deps.fetchFn,
    })
    return c.json({ voices })
  })

  app.post('/api/rooms/:code/stt-token', async (c) => {
    const claims = await requireSpeakerPlayer(
      c.req.header('authorization'),
      c.req.param('code'),
      deps.env.ROOM_TOKEN_SECRET,
      deps.isPlayerRevoked,
    )
    if (deps.sttLimiter) {
      if (!deps.sttLimiter.allow(`${claims.roomCode}:${claims.playerId}`)) {
        throw new AppError(429, 'RATE_LIMITED', undefined, { 'Retry-After': '60' })
      }
    } else {
      await enforceLimit(
        rateLimiter,
        'room-stt',
        `${claims.roomCode}:${claims.playerId}`,
        6,
        60_000,
      )
    }

    const rawBody = await parseJsonObjectOrEmpty(c.req.raw, true)
    const parsed = SttTokenRequest.safeParse(rawBody)
    if (!parsed.success) {
      throw new AppError(400, 'BAD_REQUEST')
    }

    const tokenPayload = await mintSonioxTempKey({
      voiceMode: deps.env.VOICE_MODE,
      sonioxApiKey: deps.env.SONIOX_API_KEY,
      roomCode: claims.roomCode,
      playerId: claims.playerId,
      seat: claims.seat,
      stageId: parsed.data.stageId,
      languageHints: parsed.data.languageHints,
      contextTerms: parsed.data.contextTerms,
      enableSpeakerDiarization: parsed.data.enableSpeakerDiarization,
      enableAgentTextInput: parsed.data.enableAgentTextInput,
      maxEndpointDelayMs: parsed.data.maxEndpointDelayMs,
      translationTargetLanguage: parsed.data.translationTargetLanguage,
      fetchFn: deps.fetchFn,
    })
    return c.json(tokenPayload)
  })

  app.post('/api/rooms/:code/upload-url', async (c) => {
    const claims = await requireSpeakerPlayer(
      c.req.header('authorization'),
      c.req.param('code'),
      deps.env.ROOM_TOKEN_SECRET,
      deps.isPlayerRevoked,
    )
    if (deps.uploadLimiter) {
      if (!deps.uploadLimiter.allow(`${claims.roomCode}:${claims.playerId}`)) {
        throw new AppError(429, 'RATE_LIMITED', undefined, { 'Retry-After': '60' })
      }
    } else {
      await enforceLimit(
        rateLimiter,
        'room-upload-url',
        `${claims.roomCode}:${claims.playerId}`,
        10,
        60_000,
      )
    }

    const rawBody = await parseJsonObjectOrEmpty(c.req.raw, false)
    const parsed = UploadUrlRequest.safeParse(rawBody)
    if (!parsed.success) {
      throw new AppError(400, 'BAD_REQUEST')
    }

    const plan = await createAudioUploadPlanAsync({
      roomCode: claims.roomCode,
      seat: claims.seat,
      turnId: parsed.data.turnId,
      contentType: parsed.data.contentType,
      sizeBytes: parsed.data.sizeBytes,
      nodeEnv: deps.env.NODE_ENV,
      appOrigin: deps.env.APP_ORIGIN,
      roomTokenSecret: deps.env.ROOM_TOKEN_SECRET,
      gcsBucket: deps.env.GCS_AUDIO_BUCKET,
      gcsSignerEmail: deps.env.GCS_SIGNER_EMAIL,
      gcsPrivateKeyPem: deps.env.GCS_SIGNER_PRIVATE_KEY,
      fetchFn: deps.fetchFn,
    })
    return c.json(plan)
  })
}
