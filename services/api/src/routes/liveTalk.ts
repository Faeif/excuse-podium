import { RoomCode } from '@ep/contracts'
import type { Hono } from 'hono'
import {
  buildDmTurnInput,
  createLiveDmDispatcher,
  createMockDmDispatcher,
  type DmQuotaStore,
  type DmTurnDispatcher,
  InGameDmRequest,
  LiveKitTokenRequest,
  LruDmQuotaStore,
  mintLiveKitSession,
  type RoomSceneContext,
} from '../domain/liveTalk.ts'
import { extractBearerToken, verifyPlayerToken } from '../domain/roomToken.ts'
import { SlidingWindowLimiter } from '../domain/voice.ts'
import type { ApiEnv } from '../lib/env.ts'
import { AppError } from '../lib/errors.ts'

export type LiveTalkRouteDeps = {
  env: ApiEnv
  dmQuotaStore?: DmQuotaStore
  tokenLimiter?: SlidingWindowLimiter
  dmLimiter?: SlidingWindowLimiter
  isPlayerRevoked?: (roomCode: string, playerId: string) => Promise<boolean> | boolean
  resolveSceneContext?: (
    roomCode: string,
    fallback: { sceneId?: string; leadCharacterId?: string },
  ) => Promise<RoomSceneContext | null> | RoomSceneContext | null
  dispatchDmTurn?: DmTurnDispatcher
}

async function requireValidRoomMember(
  authHeader: string | undefined,
  roomCodeRaw: string,
  secret: string,
  isPlayerRevoked?: LiveTalkRouteDeps['isPlayerRevoked'],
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
  if (isPlayerRevoked && (await isPlayerRevoked(claims.roomCode, claims.playerId))) {
    throw new AppError(401, 'INVALID_ROOM_TOKEN')
  }
  return claims
}

export function registerLiveTalkRoutes<T extends { Variables: { requestId: string } }>(
  app: Hono<T>,
  deps: LiveTalkRouteDeps,
) {
  const dmQuotaStore: DmQuotaStore = deps.dmQuotaStore ?? new LruDmQuotaStore()
  const tokenLimiter = deps.tokenLimiter ?? new SlidingWindowLimiter(10, 60_000)
  const dmLimiter = deps.dmLimiter ?? new SlidingWindowLimiter(12, 60_000)
  const dispatchDmTurn: DmTurnDispatcher =
    deps.dispatchDmTurn ??
    (deps.env.LLM_MODE === 'mock'
      ? createMockDmDispatcher()
      : createLiveDmDispatcher({
          llmMode: deps.env.LLM_MODE,
          geminiApiKey: deps.env.GEMINI_API_KEY,
          geminiModel: deps.env.GEMINI_MODEL,
          openrouterApiKey: deps.env.OPENROUTER_API_KEY,
          openrouterModel: deps.env.OPENROUTER_MODEL,
          openrouterFallbackModel: deps.env.OPENROUTER_FALLBACK_MODEL,
          voiceMode: deps.env.VOICE_MODE,
          sonioxApiKey: deps.env.SONIOX_API_KEY,
        }))

  app.post('/api/rooms/:code/livekit-token', async (c) => {
    if (deps.env.flags.liveMode !== 'on') {
      throw new AppError(403, 'FORBIDDEN')
    }
    const claims = await requireValidRoomMember(
      c.req.header('authorization'),
      c.req.param('code'),
      deps.env.ROOM_TOKEN_SECRET,
      deps.isPlayerRevoked,
    )
    if (!tokenLimiter.allow(`${claims.roomCode}:${claims.playerId}`)) {
      throw new AppError(429, 'RATE_LIMITED')
    }

    const rawBody = await c.req.json().catch(() => null)
    const parsed = LiveKitTokenRequest.safeParse(rawBody)
    if (!parsed.success) {
      throw new AppError(400, 'BAD_REQUEST')
    }

    const sceneCtx = deps.resolveSceneContext
      ? await deps.resolveSceneContext(claims.roomCode, {})
      : null

    const session = mintLiveKitSession({
      roomCode: claims.roomCode,
      playerId: claims.playerId,
      seat: claims.seat,
      role: claims.role,
      activeDefendantSeat: sceneCtx?.activeDefendantSeat ?? null,
      displayName: parsed.data.displayName,
      requestedPublish: parsed.data.canPublishAudio,
      nodeEnv: deps.env.NODE_ENV,
      livekitUrl: deps.env.LIVEKIT_URL,
      livekitApiKey: deps.env.LIVEKIT_API_KEY,
      livekitApiSecret: deps.env.LIVEKIT_API_SECRET,
    })
    return c.json(session)
  })

  app.post('/api/rooms/:code/dm', async (c) => {
    const claims = await requireValidRoomMember(
      c.req.header('authorization'),
      c.req.param('code'),
      deps.env.ROOM_TOKEN_SECRET,
      deps.isPlayerRevoked,
    )
    if (claims.role !== 'defendant' && claims.role !== 'host') {
      throw new AppError(403, 'FORBIDDEN')
    }
    if (!dmLimiter.allow(`${claims.roomCode}:${claims.playerId}`)) {
      throw new AppError(429, 'RATE_LIMITED')
    }
    if (!dispatchDmTurn) {
      throw new AppError(503, 'INTERNAL_ERROR')
    }

    const rawBody = await c.req.json().catch(() => null)
    const parsed = InGameDmRequest.safeParse(rawBody)
    if (!parsed.success) {
      throw new AppError(400, 'BAD_REQUEST')
    }

    // Authoritative server room context prevents sceneId/leadCharacterId/gossipRisk spoofing
    const sceneContext: RoomSceneContext | null = deps.resolveSceneContext
      ? await deps.resolveSceneContext(claims.roomCode, {
          sceneId: parsed.data.sceneId,
          leadCharacterId: parsed.data.leadCharacterId,
        })
      : deps.env.NODE_ENV === 'production'
        ? null
        : {
            sceneId: parsed.data.sceneId ?? 'default-scene',
            leadCharacterId: parsed.data.leadCharacterId ?? 'lead',
            castById: {},
          }

    if (!sceneContext) {
      throw new AppError(404, 'ROOM_NOT_FOUND')
    }
    if (parsed.data.targetCharacterId === sceneContext.leadCharacterId) {
      throw new AppError(400, 'BAD_REQUEST')
    }

    // Key quota strictly by authoritative room + player + server sceneId
    const quotaKey = `${claims.roomCode}:${claims.playerId}:${sceneContext.sceneId}`
    const quota = await dmQuotaStore.consume(quotaKey, parsed.data.targetCharacterId)
    if (!quota.allowed) {
      throw new AppError(429, 'QUOTA_EXCEEDED')
    }

    const dispatchInput = buildDmTurnInput({
      roomCode: claims.roomCode,
      playerId: claims.playerId,
      sceneContext,
      req: parsed.data,
      whispersRemaining: quota.whispersRemaining,
      turnsUsedForTarget: quota.turnsUsedForTarget,
    })

    const dispatched = await dispatchDmTurn(dispatchInput)

    return c.json({
      turnId: dispatched.turnId,
      channel: 'in_game_phone_dm' as const,
      roomCode: claims.roomCode,
      sceneId: sceneContext.sceneId,
      targetCharacterId: dispatchInput.targetCharacter.characterId,
      // Strictly visible only to sender + target NPC; lead character NEVER sees raw DM text
      witnessedBy: [dispatchInput.targetCharacter.characterId],
      whispersRemaining: quota.whispersRemaining,
      turnsUsedForTarget: quota.turnsUsedForTarget,
      replyText: dispatched.replyText,
      voiceNoteAudioUrl: dispatched.voiceNoteAudioUrl,
      unlockedCardTitle: dispatched.unlockedCardTitle,
      persisted: dispatched.persisted,
      observableEvent: dispatchInput.observableEvent,
    })
  })
}
