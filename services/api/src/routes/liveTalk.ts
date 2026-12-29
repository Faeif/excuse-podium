import { RoomCode, Slug } from '@ep/contracts'
import type { Hono } from 'hono'
import {
  enforceLimit,
  InMemoryRateLimiterStore,
  type RateLimiterStore,
} from '../adapters/distributedLimits.ts'
import { type DmHistoryStore, InMemoryDmHistoryStore } from '../adapters/dmHistory.ts'
import { COIN_COSTS, type WalletStore } from '../domain/billing.ts'
import { resolveLiveAudioTransport } from '../domain/discordStage.ts'
import {
  buildDmTurnInput,
  computeMeteredLiveKitTtl,
  createLiveDmDispatcher,
  createMockDmDispatcher,
  type DmQuotaStore,
  type DmTurnDispatcher,
  InGameDmRequest,
  InMemoryLiveMeterLeaseStore,
  LIVEKIT_METER_LEASE_TTL_SECONDS,
  LiveKitTokenRequest,
  type LiveMeterLeaseStore,
  LruDmQuotaStore,
  mintLiveKitSession,
  OnDemandVoiceNoteRequest,
  type RoomSceneContext,
  synthesizeWhisperVoiceNote,
} from '../domain/liveTalk.ts'
import { extractBearerToken, verifyPlayerToken } from '../domain/roomToken.ts'
import type { SlidingWindowLimiter } from '../domain/voice.ts'
import type { ApiEnv } from '../lib/env.ts'
import { AppError } from '../lib/errors.ts'

export type LiveTalkRouteDeps = {
  env: ApiEnv
  dmQuotaStore?: DmQuotaStore
  dmHistoryStore?: DmHistoryStore
  walletStore?: WalletStore
  liveMeterLeases?: LiveMeterLeaseStore
  getAuthUserId?: (req: Request) => Promise<string | null>
  fetchFn?: typeof fetch
  tokenLimiter?: SlidingWindowLimiter
  dmLimiter?: SlidingWindowLimiter
  rateLimiter?: RateLimiterStore | undefined
  isPlayerRevoked?: (roomCode: string, playerId: string) => Promise<boolean> | boolean
  resolveSceneContext?: (
    roomCode: string,
    fallback: { sceneId?: string; leadCharacterId?: string },
  ) => Promise<RoomSceneContext | null> | RoomSceneContext | null
  getParticipantCount?: (roomCode: string) => Promise<number> | number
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
  const dmHistoryStore: DmHistoryStore = deps.dmHistoryStore ?? new InMemoryDmHistoryStore()
  const liveMeterLeases: LiveMeterLeaseStore =
    deps.liveMeterLeases ?? new InMemoryLiveMeterLeaseStore()
  const rateLimiter = deps.rateLimiter ?? new InMemoryRateLimiterStore()
  const resolveWalletUserId = async (req: Request, playerId: string): Promise<string> => {
    if (deps.getAuthUserId) {
      const authUser = await deps.getAuthUserId(req).catch(() => null)
      if (authUser) return authUser
    }
    return `player:${playerId}`
  }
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
          fetchFn: deps.fetchFn,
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
    if (deps.tokenLimiter) {
      if (!deps.tokenLimiter.allow(`${claims.roomCode}:${claims.playerId}`)) {
        throw new AppError(429, 'RATE_LIMITED', undefined, { 'Retry-After': '60' })
      }
    } else {
      await enforceLimit(
        rateLimiter,
        'livekit-token',
        `${claims.roomCode}:${claims.playerId}`,
        15,
        60_000,
      )
    }

    const rawBody = await c.req.json().catch(() => null)
    const parsed = LiveKitTokenRequest.safeParse(rawBody)
    if (!parsed.success) {
      throw new AppError(400, 'BAD_REQUEST')
    }

    const sceneCtx = deps.resolveSceneContext
      ? await deps.resolveSceneContext(claims.roomCode, {})
      : null

    let ttlSec: number | undefined
    if (parsed.data.canPublishAudio && deps.walletStore) {
      const actorId = await resolveWalletUserId(c.req.raw, claims.playerId)
      const wallet = await deps.walletStore.getOrInitWallet(actorId)
      if (wallet.totalBalance < COIN_COSTS.liveVoiceTick12s) {
        return c.json(
          {
            error: 'QUOTA_EXCEEDED',
            requiredCoins: COIN_COSTS.liveVoiceTick12s,
            wallet,
          },
          402,
        )
      }
      ttlSec = computeMeteredLiveKitTtl(wallet.totalBalance, COIN_COSTS.liveVoiceTick12s)
      await liveMeterLeases.grant(claims.roomCode, actorId, LIVEKIT_METER_LEASE_TTL_SECONDS)
    }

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
      ...(ttlSec !== undefined && { ttlSec }),
    })
    const participantCount = deps.getParticipantCount
      ? await deps.getParticipantCount(claims.roomCode)
      : 1
    const stageTransport = resolveLiveAudioTransport({
      roomCode: claims.roomCode,
      participantCount,
      isSpeaker: session.canPublish,
      livekitUrl: session.url,
      livekitToken: session.token,
      hlsBaseUrl: deps.env.LIVE_HLS_ORIGIN,
    })
    return c.json({ ...session, stageTransport })
  })

  app.get('/api/rooms/:code/livekit-lease', async (c) => {
    if (deps.env.flags.liveMode !== 'on') {
      throw new AppError(403, 'FORBIDDEN')
    }
    const claims = await requireValidRoomMember(
      c.req.header('authorization'),
      c.req.param('code'),
      deps.env.ROOM_TOKEN_SECRET,
      deps.isPlayerRevoked,
    )
    const actorId = await resolveWalletUserId(c.req.raw, claims.playerId)
    const active = await liveMeterLeases.isActive(claims.roomCode, actorId)
    return c.json({ active })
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
    if (deps.dmLimiter) {
      if (!deps.dmLimiter.allow(`${claims.roomCode}:${claims.playerId}`)) {
        throw new AppError(429, 'RATE_LIMITED', undefined, { 'Retry-After': '60' })
      }
    } else {
      await enforceLimit(
        rateLimiter,
        'room-dm',
        `${claims.roomCode}:${claims.playerId}`,
        25,
        60_000,
      )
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
    let persisted = false
    try {
      persisted = await dmHistoryStore.appendTurn({
        turnId: dispatched.turnId,
        roomCode: claims.roomCode,
        playerId: claims.playerId,
        sceneId: sceneContext.sceneId,
        targetCharacterId: dispatchInput.targetCharacter.characterId,
        playerMessage: dispatchInput.message,
        npcReply: dispatched.replyText,
        unlockedCardTitle: dispatched.unlockedCardTitle,
        suspicionDelta: dispatchInput.observableEvent.suspicionDelta,
        gossipLeakLine: dispatchInput.observableEvent.gossipLeakLine,
      })
    } catch {
      persisted = false
    }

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
      persisted,
      observableEvent: dispatchInput.observableEvent,
    })
  })

  app.get('/api/rooms/:code/dm/history', async (c) => {
    const claims = await requireValidRoomMember(
      c.req.header('authorization'),
      c.req.param('code'),
      deps.env.ROOM_TOKEN_SECRET,
      deps.isPlayerRevoked,
    )
    if (claims.role !== 'defendant' && claims.role !== 'host') {
      throw new AppError(403, 'FORBIDDEN')
    }

    const rawSceneId = c.req.query('sceneId')
    let sceneId: string | undefined
    if (rawSceneId !== undefined && rawSceneId !== '') {
      const parsedScene = Slug.safeParse(rawSceneId)
      if (!parsedScene.success) {
        throw new AppError(400, 'BAD_REQUEST')
      }
      sceneId = parsedScene.data
    }

    const sceneCtx = deps.resolveSceneContext
      ? await deps.resolveSceneContext(claims.roomCode, { sceneId })
      : null
    const resolvedSceneId = sceneCtx?.sceneId ?? sceneId ?? 'default-scene'

    const history = await dmHistoryStore.getHistory({
      roomCode: claims.roomCode,
      playerId: claims.playerId,
      sceneId: resolvedSceneId,
    })
    return c.json(history)
  })

  app.post('/api/rooms/:code/dm/voice-note', async (c) => {
    const claims = await requireValidRoomMember(
      c.req.header('authorization'),
      c.req.param('code'),
      deps.env.ROOM_TOKEN_SECRET,
      deps.isPlayerRevoked,
    )
    if (claims.role !== 'defendant' && claims.role !== 'host') {
      throw new AppError(403, 'FORBIDDEN')
    }
    if (deps.dmLimiter) {
      if (!deps.dmLimiter.allow(`${claims.roomCode}:${claims.playerId}:vn`)) {
        throw new AppError(429, 'RATE_LIMITED', undefined, { 'Retry-After': '60' })
      }
    } else {
      await enforceLimit(
        rateLimiter,
        'room-dm-vn',
        `${claims.roomCode}:${claims.playerId}`,
        25,
        60_000,
      )
    }

    const rawBody = await c.req.json().catch(() => null)
    const parsed = OnDemandVoiceNoteRequest.safeParse(rawBody)
    if (!parsed.success) {
      throw new AppError(400, 'BAD_REQUEST')
    }

    if (deps.env.VOICE_MODE !== 'soniox' || !deps.env.SONIOX_API_KEY) {
      throw new AppError(503, 'INTERNAL_ERROR')
    }

    const actorUserId = await resolveWalletUserId(c.req.raw, claims.playerId)
    const spendIdemKey = `voice_note:${claims.roomCode}:${claims.playerId}:${parsed.data.turnId}`
    let updatedWallet = null
    let effectiveVoiceNoteCost: number = COIN_COSTS.voiceNote
    let spentPaid = 0
    let spentPromo = 0
    let alreadyProcessed = false

    if (deps.walletStore) {
      const currentWallet = await deps.walletStore.getOrInitWallet(actorUserId)
      effectiveVoiceNoteCost = currentWallet.vip.perks.voiceNoteCost
      const spend = await deps.walletStore.spendCoins({
        userId: actorUserId,
        amount: effectiveVoiceNoteCost,
        reason: 'voice_note',
        idempotencyKey: spendIdemKey,
        refId: parsed.data.turnId,
      })
      if (!spend.ok) {
        return c.json(
          { error: 'QUOTA_EXCEEDED', requiredCoins: effectiveVoiceNoteCost, wallet: spend.wallet },
          402,
        )
      }
      if (spend.alreadyProcessed) {
        return c.json({ error: 'INVALID_PHASE', wallet: spend.wallet }, 409)
      }
      updatedWallet = spend.wallet
      spentPaid = spend.spentPaid ?? 0
      spentPromo = spend.spentPromo ?? 0
      alreadyProcessed = spend.alreadyProcessed
    }

    const sceneCtx = deps.resolveSceneContext
      ? await deps.resolveSceneContext(claims.roomCode, {})
      : null
    const voiceId = sceneCtx?.castById[parsed.data.targetCharacterId]?.voiceId ?? 'Daniel'

    const refundOnFailure = async () => {
      if (!deps.walletStore || alreadyProcessed || spentPaid + spentPromo <= 0) return
      const refunded = await deps.walletStore.creditCoins({
        userId: actorUserId,
        paidDelta: spentPaid,
        promoDelta: spentPromo,
        isRefund: true,
        reason: 'voice_note_refund',
        idempotencyKey: `refund:${spendIdemKey}`,
        refId: parsed.data.turnId,
      })
      updatedWallet = refunded.wallet
    }

    let voiceNoteAudioUrl: string | null = null
    try {
      voiceNoteAudioUrl = await synthesizeWhisperVoiceNote({
        sonioxApiKey: deps.env.SONIOX_API_KEY,
        voiceId,
        text: parsed.data.text,
        doFetch: deps.fetchFn ?? fetch,
      })
    } catch {
      await refundOnFailure()
      return c.json(
        {
          turnId: parsed.data.turnId,
          voiceNoteAudioUrl: null,
          spent: 0,
          refunded: true,
          wallet: updatedWallet,
        },
        502,
      )
    }

    if (!voiceNoteAudioUrl) {
      await refundOnFailure()
      return c.json(
        {
          turnId: parsed.data.turnId,
          voiceNoteAudioUrl: null,
          spent: 0,
          refunded: true,
          wallet: updatedWallet,
        },
        502,
      )
    }

    return c.json({
      turnId: parsed.data.turnId,
      voiceNoteAudioUrl,
      spent: effectiveVoiceNoteCost,
      refunded: false,
      wallet: updatedWallet,
    })
  })
}
