import { randomUUID } from 'node:crypto'
import type { Hono } from 'hono'
import { type ClonedVoiceStore, InMemoryClonedVoiceStore } from '../adapters/clonedVoices.ts'
import type { WebPushDispatcher } from '../adapters/webPush.ts'
import { COIN_COSTS, InMemoryWalletStore, type WalletStore } from '../domain/billing.ts'
import { forgetVoice, type VoiceKeeper } from '../domain/clonedVoices.ts'
import { extractBearerToken, verifyPlayerToken } from '../domain/roomToken.ts'
import { resetVoiceListCache, SlidingWindowLimiter } from '../domain/voice.ts'
import {
  createSonioxClonedVoice,
  fetchSonioxClonedVoice,
  MAX_VOICE_CLONE_BYTES,
  MIN_VOICE_CLONE_BYTES,
  normalizeCloneAudioMime,
  SonioxVoiceCloneError,
  synthesizeClonedVoicePreview,
  VoiceCloneMetadataSchema,
  VoicePreviewRequestSchema,
} from '../domain/voiceClone.ts'
import type { ApiEnv } from '../lib/env.ts'
import { AppError } from '../lib/errors.ts'

export type VoiceCloneRouteDeps = {
  env: ApiEnv
  walletStore?: WalletStore
  clonedVoiceStore?: ClonedVoiceStore
  getAuthUserId?: (req: Request) => Promise<string | null>
  files?: VoiceKeeper['files']
  fetchFn?: typeof fetch
  cloneLimiter?: SlidingWindowLimiter
  previewLimiter?: SlidingWindowLimiter
  push?: WebPushDispatcher
}

function notifyVoiceReady(
  push: WebPushDispatcher | undefined,
  userId: string,
  voiceId: string,
  voiceName: string,
): void {
  if (!push || userId.startsWith('player:')) return
  push.enqueue({
    userId,
    category: 'voice_ready',
    urgent: true,
    dedupeKey: `voice-ready:${voiceId}`,
    topic: `vc_${voiceId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24) || 'ready'}`,
    ttlSeconds: 3600,
    tag: `voice-ready-${voiceId}`,
    url: '/settings?tab=audio',
    event: { kind: 'voice_ready', voiceName: voiceName.slice(0, 48) },
  })
}

async function resolveActorUserId(
  req: Request,
  env: ApiEnv,
  getAuthUserId?: (req: Request) => Promise<string | null>,
): Promise<string | null> {
  if (getAuthUserId) {
    const authUser = await getAuthUserId(req).catch(() => null)
    if (authUser) return authUser
  }
  const bearer = extractBearerToken(req.headers.get('authorization') ?? undefined)
  if (bearer) {
    const claims = verifyPlayerToken(bearer, env.ROOM_TOKEN_SECRET)
    if (claims) return `player:${claims.playerId}`
  }
  return null
}

function isVoiceCloneConfigured(env: ApiEnv): boolean {
  return env.VOICE_MODE === 'soniox' && Boolean(env.SONIOX_API_KEY)
}

export function registerVoiceCloneRoutes<T extends { Variables: { requestId: string } }>(
  app: Hono<T>,
  deps: VoiceCloneRouteDeps,
) {
  const walletStore = deps.walletStore ?? new InMemoryWalletStore()
  const clonedVoiceStore = deps.clonedVoiceStore ?? new InMemoryClonedVoiceStore()
  const cloneLimiter = deps.cloneLimiter ?? new SlidingWindowLimiter(6, 60_000)
  const previewLimiter = deps.previewLimiter ?? new SlidingWindowLimiter(15, 60_000)

  app.get('/api/voices/cloned', async (c) => {
    const userId = await resolveActorUserId(c.req.raw, deps.env, deps.getAuthUserId)
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')

    const configured = isVoiceCloneConfigured(deps.env)
    const [records, wallet] = await Promise.all([
      clonedVoiceStore.listByUser(userId),
      walletStore.getOrInitWallet(userId),
    ])

    // Refresh any in-flight processing voices live against Soniox
    const refreshed = await Promise.all(
      records.map(async (rec) => {
        if (
          configured &&
          deps.env.SONIOX_API_KEY &&
          (rec.status === 'processing' || rec.status === 'not_computed')
        ) {
          const live = await fetchSonioxClonedVoice({
            sonioxApiKey: deps.env.SONIOX_API_KEY,
            voiceId: rec.voiceId,
            fetchFn: deps.fetchFn,
          }).catch(() => null)
          if (live && live.status !== rec.status) {
            const updated = await clonedVoiceStore.updateStatus(
              userId,
              rec.voiceId,
              live.status,
              live.errorMessage,
            )
            if (live.status === 'ready') {
              resetVoiceListCache()
              notifyVoiceReady(deps.push, userId, rec.voiceId, rec.name)
            }
            return updated ?? rec
          }
        }
        return rec
      }),
    )

    return c.json({
      configured,
      costCoins: wallet.vip.freeVoiceClonesRemaining > 0 ? 0 : wallet.vip.perks.voiceCloneCost,
      baseCostCoins: COIN_COSTS.voiceClone,
      freeClonesRemaining: wallet.vip.freeVoiceClonesRemaining,
      maxClonedVoices: wallet.vip.perks.maxClonedVoices,
      proAudioTags: wallet.vip.perks.proAudioTags,
      voices: refreshed,
    })
  })

  app.post('/api/voices/clone', async (c) => {
    const userId = await resolveActorUserId(c.req.raw, deps.env, deps.getAuthUserId)
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')
    if (!cloneLimiter.allow(userId)) throw new AppError(429, 'RATE_LIMITED')

    if (!isVoiceCloneConfigured(deps.env) || !deps.env.SONIOX_API_KEY) {
      return c.json({ error: 'VOICE_CLONE_UNAVAILABLE' }, 503)
    }

    const formData = await c.req.formData().catch(() => null)
    if (!formData) throw new AppError(400, 'BAD_REQUEST')

    const rawName = formData.get('name')
    const rawConsent = formData.get('consentConfirmed')
    const rawFile = formData.get('file')

    const parsedMeta = VoiceCloneMetadataSchema.safeParse({
      name: typeof rawName === 'string' ? rawName : '',
      consentConfirmed: rawConsent === 'true' || rawConsent === '1',
    })
    if (!parsedMeta.success) {
      return c.json({ error: 'INVALID_CLONE_METADATA' }, 400)
    }

    if (!(rawFile instanceof Blob)) {
      return c.json({ error: 'AUDIO_FILE_REQUIRED' }, 400)
    }
    const normalizedMime = normalizeCloneAudioMime(rawFile.type || 'audio/webm')
    if (!normalizedMime) {
      return c.json({ error: 'UNSUPPORTED_AUDIO_FORMAT' }, 400)
    }
    if (rawFile.size < MIN_VOICE_CLONE_BYTES) {
      return c.json({ error: 'AUDIO_TOO_SHORT' }, 400)
    }
    if (rawFile.size > MAX_VOICE_CLONE_BYTES) {
      return c.json({ error: 'AUDIO_TOO_LARGE' }, 413)
    }

    const [existingVoices, preWallet] = await Promise.all([
      clonedVoiceStore.listByUser(userId),
      walletStore.getOrInitWallet(userId),
    ])
    if (existingVoices.length >= preWallet.vip.perks.maxClonedVoices) {
      return c.json(
        {
          error: 'VOICE_CLONE_LIMIT_REACHED',
          maxClonedVoices: preWallet.vip.perks.maxClonedVoices,
        },
        409,
      )
    }

    const rawIdem = c.req.header('x-idempotency-key')?.trim()
    const idempotencyKey =
      rawIdem && rawIdem.length >= 6 && rawIdem.length <= 120
        ? `voice_clone:${userId}:${rawIdem}`
        : `voice_clone:${userId}:${randomUUID()}`

    let usedFreeSlot = false
    let spentCoins = 0
    let activeWallet = preWallet
    let refundPaid = 0
    let refundPromo = 0

    if (preWallet.vip.freeVoiceClonesRemaining > 0) {
      const slotRes = await walletStore.consumeFreeVoiceCloneSlot(userId)
      if (slotRes.ok) {
        usedFreeSlot = true
        activeWallet = slotRes.wallet
      }
    }

    if (!usedFreeSlot) {
      const effectiveCost = preWallet.vip.perks.voiceCloneCost
      const spend = await walletStore.spendCoins({
        userId,
        amount: effectiveCost,
        reason: 'voice_clone',
        idempotencyKey,
        refId: parsedMeta.data.name,
      })
      if (!spend.ok) {
        return c.json(
          {
            error: 'QUOTA_EXCEEDED',
            requiredCoins: effectiveCost,
            wallet: spend.wallet,
          },
          402,
        )
      }
      spentCoins = effectiveCost
      activeWallet = spend.wallet
      const debitEntry = spend.wallet.recentLedger[0]
      refundPaid = debitEntry ? Math.max(0, -debitEntry.deltaPaid) : 0
      refundPromo = debitEntry ? Math.max(0, -debitEntry.deltaPromo) : effectiveCost - refundPaid
    }

    const audioBytes = new Uint8Array(await rawFile.arrayBuffer())
    const filename =
      'name' in rawFile && typeof rawFile.name === 'string' ? rawFile.name : undefined

    try {
      const created = await createSonioxClonedVoice({
        sonioxApiKey: deps.env.SONIOX_API_KEY,
        // Everybody's voices share one project there, which takes every name only once.
        name: `voice-${randomUUID()}`,
        audioBytes,
        mimeType: normalizedMime,
        filename,
        fetchFn: deps.fetchFn,
      })

      const record = await clonedVoiceStore.create({
        voiceId: created.voiceId,
        userId,
        name: parsedMeta.data.name,
        status: created.status,
        errorMessage: created.errorMessage,
        consentConfirmed: true,
      })

      resetVoiceListCache()

      return c.json(
        {
          voice: record,
          spent: spentCoins,
          usedFreeSlot,
          wallet: activeWallet,
        },
        201,
      )
    } catch (err) {
      let refundedApplied = false
      let refundedWallet = activeWallet
      if (usedFreeSlot) {
        refundedWallet = await walletStore.restoreFreeVoiceCloneSlot(userId)
        refundedApplied = true
      } else {
        const refunded = await walletStore.creditCoins({
          userId,
          paidDelta: refundPaid,
          promoDelta: refundPromo,
          reason: 'voice_clone_refund',
          idempotencyKey: `refund:${idempotencyKey}`,
          refId: parsedMeta.data.name,
        })
        refundedApplied = refunded.applied
        refundedWallet = refunded.wallet
      }
      if (err instanceof SonioxVoiceCloneError) {
        return c.json(
          {
            error: err.code,
            refunded: refundedApplied,
            wallet: refundedWallet,
          },
          err.httpStatus as 400 | 502,
        )
      }
      return c.json(
        {
          error: 'UPSTREAM_VOICE_CLONE_ERROR',
          refunded: refundedApplied,
          wallet: refundedWallet,
        },
        502,
      )
    }
  })

  app.get('/api/voices/cloned/:voiceId', async (c) => {
    const userId = await resolveActorUserId(c.req.raw, deps.env, deps.getAuthUserId)
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')

    const voiceId = c.req.param('voiceId').trim()
    if (!voiceId || voiceId.length > 128) throw new AppError(400, 'BAD_REQUEST')

    const record = await clonedVoiceStore.getByUserAndId(userId, voiceId)
    if (!record) throw new AppError(404, 'NOT_FOUND')

    if (
      isVoiceCloneConfigured(deps.env) &&
      deps.env.SONIOX_API_KEY &&
      (record.status === 'processing' || record.status === 'not_computed')
    ) {
      const live = await fetchSonioxClonedVoice({
        sonioxApiKey: deps.env.SONIOX_API_KEY,
        voiceId,
        fetchFn: deps.fetchFn,
      }).catch(() => null)
      if (live && live.status !== record.status) {
        const updated = await clonedVoiceStore.updateStatus(
          userId,
          voiceId,
          live.status,
          live.errorMessage,
        )
        if (live.status === 'ready') {
          resetVoiceListCache()
          notifyVoiceReady(deps.push, userId, voiceId, record.name)
        }
        return c.json({ voice: updated ?? record })
      }
    }

    return c.json({ voice: record })
  })

  app.post('/api/voices/cloned/:voiceId/preview', async (c) => {
    const userId = await resolveActorUserId(c.req.raw, deps.env, deps.getAuthUserId)
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')
    if (!previewLimiter.allow(userId)) throw new AppError(429, 'RATE_LIMITED')

    if (!isVoiceCloneConfigured(deps.env) || !deps.env.SONIOX_API_KEY) {
      return c.json({ error: 'VOICE_CLONE_UNAVAILABLE' }, 503)
    }

    const voiceId = c.req.param('voiceId').trim()
    const record = await clonedVoiceStore.getByUserAndId(userId, voiceId)
    if (!record) throw new AppError(404, 'NOT_FOUND')
    if (record.status !== 'ready') {
      return c.json({ error: 'VOICE_NOT_READY', status: record.status }, 409)
    }

    const rawBody = await c.req.json().catch(() => null)
    const parsed = VoicePreviewRequestSchema.safeParse(rawBody)
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')

    const audioUrl = await synthesizeClonedVoicePreview({
      sonioxApiKey: deps.env.SONIOX_API_KEY,
      voiceId,
      text: parsed.data.text,
      audioTag: parsed.data.audioTag,
      fetchFn: deps.fetchFn,
    })
    if (!audioUrl) {
      return c.json({ error: 'PREVIEW_FAILED' }, 502)
    }
    return c.json({ voiceId, audioUrl })
  })

  app.delete('/api/voices/cloned/:voiceId', async (c) => {
    const userId = await resolveActorUserId(c.req.raw, deps.env, deps.getAuthUserId)
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')

    const voiceId = c.req.param('voiceId').trim()
    const record = await clonedVoiceStore.getByUserAndId(userId, voiceId)
    if (!record) throw new AppError(404, 'NOT_FOUND')

    // First: when this fails the voice is still listed, and deleting it can be tried again.
    const sonioxApiKey = isVoiceCloneConfigured(deps.env) ? deps.env.SONIOX_API_KEY : undefined
    await forgetVoice(voiceId, { sonioxApiKey, files: deps.files, fetchFn: deps.fetchFn })
    await clonedVoiceStore.delete(userId, voiceId)
    resetVoiceListCache()
    return c.json({ deleted: true, voiceId })
  })
}
