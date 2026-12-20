import { createHmac, randomUUID } from 'node:crypto'
import { RoomCode, Slug } from '@ep/contracts'
import { z } from 'zod'
import { AppError } from '../lib/errors.ts'

export const LIVEKIT_TOKEN_TTL_SECONDS = 300
export const LIVEKIT_NBF_LEEWAY_SECONDS = 10
export const MAX_WHISPERS_PER_SCENE = 2
export const MAX_TURNS_PER_WHISPER = 2

const safeSingleLineText = (maxCodePoints: number) =>
  z
    .string()
    .refine((v) => !/[\p{Cc}\p{Cf}]/u.test(v), { message: 'no control or invisible chars' })
    .transform((v) =>
      v
        .normalize('NFC')
        .replace(/\u0e4d\u0e32/g, '\u0e33')
        .trim(),
    )
    .refine((v) => v.length >= 1 && [...v].length <= maxCodePoints, { message: 'invalid length' })

export const LiveKitTokenRequest = z
  .object({
    displayName: safeSingleLineText(32),
    canPublishAudio: z.boolean().default(true),
  })
  .strict()

export const InGameDmRequest = z
  .object({
    sceneId: Slug.optional(),
    targetCharacterId: Slug,
    targetCharacterName: safeSingleLineText(40).optional(),
    leadCharacterId: Slug.optional(),
    senderDisplayName: safeSingleLineText(32),
    message: safeSingleLineText(240),
    requestVoiceNote: z.boolean().default(false),
  })
  .strict()
  .refine((d) => !d.leadCharacterId || d.targetCharacterId !== d.leadCharacterId, {
    message: 'cannot whisper directly to the lead character',
    path: ['targetCharacterId'],
  })

export type InGameDmRequest = z.infer<typeof InGameDmRequest>

/**
 * Data-driven character traits loaded from official stages OR user/AI-created UGC EpisodeSpecs.
 * Zero hardcoded character IDs in engine logic.
 */
export interface CharacterTraitSpec {
  characterId: string
  displayName: string
  isLead?: boolean
  gossipRisk?: boolean
  jealousyWeight?: number
  suspicionBase?: number
  voiceId?: string
  styleHint?: string
}

export interface RoomSceneContext {
  sceneId: string
  leadCharacterId: string
  castById: Record<string, CharacterTraitSpec>
  activeDefendantSeat?: number | null
}

export interface DmQuotaCheckResult {
  allowed: boolean
  whispersRemaining: number
  turnsUsedForTarget: number
}

export interface DmQuotaStore {
  consume(key: string, targetCharacterId: string): Promise<DmQuotaCheckResult> | DmQuotaCheckResult
}

export interface DmTurnDispatchInput {
  roomCode: string
  playerId: string
  sceneId: string
  leadCharacterId: string
  targetCharacter: CharacterTraitSpec
  senderDisplayName: string
  message: string
  requestVoiceNote: boolean
  whispersRemaining: number
  turnsUsedForTarget: number
  observableEvent: {
    audienceCharacterId: string
    signalText: string
    suspicionDelta: number
    jealousyDelta: number
    gossipLeakTriggered: boolean
    gossipLeakLine: string | null
  }
}

export interface DmTurnDispatchResult {
  turnId: string
  replyText: string | null
  voiceNoteAudioUrl: string | null
  unlockedCardTitle: string | null
  persisted: boolean
}

export type DmTurnDispatcher = (
  input: DmTurnDispatchInput,
) => Promise<DmTurnDispatchResult> | DmTurnDispatchResult

export interface DmQuotaState {
  whispersUsed: number
  turnsByTarget: Record<string, number>
}

/**
 * True LRU bounded store for tests / single-node dev.
 * Production deployments should pass a Redis-backed `DmQuotaStore` implementation.
 */
export class LruDmQuotaStore implements DmQuotaStore {
  private readonly store = new Map<string, DmQuotaState>()

  constructor(private readonly maxEntries = 2000) {}

  consume(key: string, targetCharacterId: string): DmQuotaCheckResult {
    const existing = this.store.get(key)
    if (existing) {
      // Refresh LRU recency
      this.store.delete(key)
      this.store.set(key, existing)
    } else if (this.store.size >= this.maxEntries) {
      const oldest = this.store.keys().next().value
      if (oldest !== undefined) this.store.delete(oldest)
    }

    const current = existing ?? { whispersUsed: 0, turnsByTarget: {} }
    const targetTurns = current.turnsByTarget[targetCharacterId] ?? 0

    const isNewThread = targetTurns === 0
    if (isNewThread && current.whispersUsed >= MAX_WHISPERS_PER_SCENE) {
      return {
        allowed: false,
        whispersRemaining: 0,
        turnsUsedForTarget: targetTurns,
      }
    }
    if (targetTurns >= MAX_TURNS_PER_WHISPER) {
      return {
        allowed: false,
        whispersRemaining: Math.max(0, MAX_WHISPERS_PER_SCENE - current.whispersUsed),
        turnsUsedForTarget: targetTurns,
      }
    }

    const nextWhispersUsed = isNewThread ? current.whispersUsed + 1 : current.whispersUsed
    const nextTurns = targetTurns + 1
    current.whispersUsed = nextWhispersUsed
    current.turnsByTarget[targetCharacterId] = nextTurns
    this.store.set(key, current)

    return {
      allowed: true,
      whispersRemaining: Math.max(0, MAX_WHISPERS_PER_SCENE - nextWhispersUsed),
      turnsUsedForTarget: nextTurns,
    }
  }
}

function base64UrlJson(obj: Record<string, unknown>): string {
  return Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url')
}

export function signLiveKitJwt(params: {
  apiKey: string
  apiSecret: string
  roomName: string
  identity: string
  name: string
  canPublish: boolean
  nowSec?: number
  ttlSec?: number
}): string {
  const now = params.nowSec ?? Math.floor(Date.now() / 1000)
  const exp = now + (params.ttlSec ?? LIVEKIT_TOKEN_TTL_SECONDS)
  const header = base64UrlJson({ alg: 'HS256', typ: 'JWT' })
  const payload = base64UrlJson({
    iss: params.apiKey,
    sub: params.identity,
    jti: params.identity,
    name: params.name,
    nbf: now - LIVEKIT_NBF_LEEWAY_SECONDS,
    exp,
    video: {
      roomJoin: true,
      room: params.roomName,
      canPublish: params.canPublish,
      canSubscribe: true,
      canPublishData: params.canPublish,
    },
  })
  const sig = createHmac('sha256', params.apiSecret)
    .update(`${header}.${payload}`)
    .digest('base64url')
  return `${header}.${payload}.${sig}`
}

export function mintLiveKitSession(params: {
  roomCode: string
  playerId: string
  seat: number
  role: 'host' | 'defendant' | 'jury' | 'bot'
  activeDefendantSeat?: number | null
  displayName: string
  requestedPublish: boolean
  nodeEnv: 'development' | 'test' | 'production'
  livekitUrl?: string
  livekitApiKey?: string
  livekitApiSecret?: string
  nowSec?: number
}) {
  const code = RoomCode.parse(params.roomCode)
  const roomName = `ep-room-${code.toLowerCase()}`
  const isAuthorizedSpeaker =
    params.role === 'host' ||
    (params.role === 'defendant' &&
      (params.activeDefendantSeat == null || params.activeDefendantSeat === params.seat))
  const canPublish = params.requestedPublish && isAuthorizedSpeaker

  if (params.livekitUrl && params.livekitApiKey && params.livekitApiSecret) {
    const token = signLiveKitJwt({
      apiKey: params.livekitApiKey,
      apiSecret: params.livekitApiSecret,
      roomName,
      identity: `${code}:${params.playerId}`,
      name: params.displayName,
      canPublish,
      nowSec: params.nowSec,
    })
    return {
      url: params.livekitUrl,
      roomName,
      token,
      canPublish,
      expiresInSeconds: LIVEKIT_TOKEN_TTL_SECONDS,
      mock: false,
    }
  }

  if (params.nodeEnv === 'production') {
    throw new AppError(503, 'INTERNAL_ERROR')
  }

  return {
    url: 'wss://mock.livekit.local',
    roomName,
    token: `mock_livekit_${code}_${params.playerId}`,
    canPublish,
    expiresInSeconds: LIVEKIT_TOKEN_TTL_SECONDS,
    mock: true,
  }
}

export function buildDmTurnInput(params: {
  roomCode: string
  playerId: string
  sceneContext: RoomSceneContext
  req: InGameDmRequest
  whispersRemaining: number
  turnsUsedForTarget: number
}): DmTurnDispatchInput {
  const { req, sceneContext } = params
  if (req.targetCharacterId === sceneContext.leadCharacterId) {
    throw new AppError(400, 'BAD_REQUEST')
  }
  const trait = sceneContext.castById[req.targetCharacterId] ?? {
    characterId: req.targetCharacterId,
    displayName: req.targetCharacterName ?? req.targetCharacterId,
    gossipRisk: false,
    jealousyWeight: 6,
    suspicionBase: 8,
  }

  const suspicionDelta = (trait.suspicionBase ?? 8) + params.turnsUsedForTarget * 4
  const jealousyDelta = Math.max(0, Math.min(30, trait.jealousyWeight ?? 6))
  const gossipLeakTriggered = Boolean(trait.gossipRisk) && params.turnsUsedForTarget >= 2
  const gossipLeakLine = gossipLeakTriggered
    ? `${trait.displayName} hinted that ${req.senderDisplayName} was secretly texting them during the scene.`
    : null

  return {
    roomCode: params.roomCode,
    playerId: params.playerId,
    sceneId: sceneContext.sceneId,
    leadCharacterId: sceneContext.leadCharacterId,
    targetCharacter: trait,
    senderDisplayName: req.senderDisplayName,
    message: req.message,
    requestVoiceNote: req.requestVoiceNote,
    whispersRemaining: params.whispersRemaining,
    turnsUsedForTarget: params.turnsUsedForTarget,
    observableEvent: {
      audienceCharacterId: sceneContext.leadCharacterId,
      signalText: `${req.senderDisplayName} was spotted secretly messaging ${trait.displayName} (turn ${params.turnsUsedForTarget}).`,
      suspicionDelta,
      jealousyDelta,
      gossipLeakTriggered,
      gossipLeakLine,
    },
  }
}

export function createMockDmDispatcher(): DmTurnDispatcher {
  return (input) => ({
    turnId: `dm_${randomUUID().slice(0, 8)}`,
    replyText: `[${input.targetCharacter.displayName}] Got it — keeping your whisper quiet for now.`,
    voiceNoteAudioUrl: null,
    unlockedCardTitle:
      input.turnsUsedForTarget === 2 ? `Alibi: ${input.targetCharacter.displayName}` : null,
    persisted: true,
  })
}
