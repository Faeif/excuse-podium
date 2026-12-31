import { createHash } from 'node:crypto'
import {
  CreateFrameClipRequest,
  Locale,
  normalizeContentLocale,
  PLANNED_PUBLIC_LOCALES,
  resolveStoryLanguageSupport,
  SAGA_MODEL_COIN_COST,
  SAGA_TTS_COIN_COST,
  SagaForkRequest,
  type SagaModelTier,
  type SagaSpec,
  SagaTtsRequest,
  SagaTurnRequest,
  type SagaTurnStreamEvent,
  Slug,
  sttHintForLocale,
} from '@ep/contracts'
import { getAnyCatalogSagaSpec } from '@ep/scenarios'
import type { Hono } from 'hono'
import { stream } from 'hono/streaming'
import type { Pool } from 'pg'
import {
  type ConcurrencyLockStore,
  InMemoryConcurrencyLockStore,
} from '../adapters/distributedLimits.ts'
import type { FileStore } from '../adapters/fileStore.ts'
import {
  createInMemorySagaStore,
  createPostgresSagaStore,
  type SagaStore,
} from '../adapters/sagaStore.ts'
import type { WalletStore } from '../domain/billing.ts'
import { SONIOX_TTS_REST_URL } from '../domain/liveTalk.ts'
import {
  buildNodePreloadUrls,
  computeNextCandidateNodes,
  parseStartClockMinutes,
  resolveBeatMedia,
  resolveSafeAssetUrl,
  runStreamingSagaTurn,
} from '../domain/sagaDirector.ts'
import { loadPublishedStoryTranslation } from '../domain/translationMemory.ts'
import { SONIOX_TTS_MODEL } from '../domain/voice.ts'
import type { ApiEnv } from '../lib/env.ts'
import { AppError } from '../lib/errors.ts'
import type { Logger } from '../lib/logger.ts'
import type { CreatedStorySource } from './createdStories.ts'

export interface SagaRouteDeps {
  env: ApiEnv
  pool?: Pool | undefined
  files?: FileStore | undefined
  sagaStore?: SagaStore | undefined
  walletStore?: WalletStore | undefined
  concurrencyLocks?: ConcurrencyLockStore | undefined
  created?: CreatedStorySource | undefined
  getUserId?: ((req: Request) => Promise<string | null>) | undefined
  fetchFn?: typeof fetch | undefined
  logger?: Pick<Logger, 'warn' | 'info'> | undefined
}

async function resolveSagaSpec(
  req: Request,
  storyId: string,
  created?: CreatedStorySource,
  locale: 'th' | 'en' = 'th',
): Promise<{ storyKind: 'catalog' | 'story'; spec: SagaSpec } | null> {
  const catalogSpec = getAnyCatalogSagaSpec(storyId, locale)
  if (catalogSpec) return { storyKind: 'catalog', spec: catalogSpec }
  if (created?.find) {
    const made = await created.find(req, storyId).catch(() => null)
    if (made && 'saga' in made.story && made.story.saga) {
      return { storyKind: 'story', spec: made.story.saga }
    }
  }
  return null
}

/** Strips server-only secret directorBriefs & slash directives before sending Saga structure to clients. */
function toPublicSagaSpec(spec: SagaSpec) {
  const nodeMap = new Map(spec.eventGraph.nodes.map((n) => [n.id, n]))
  const publicOpenings = (spec.worldBible.openings ?? []).map((route) => {
    const startNode = nodeMap.get(route.startNodeId) ?? spec.eventGraph.nodes[0]
    const resolvedFrames =
      route.scriptedFrames && startNode
        ? route.scriptedFrames.map((beat, idx) => ({
            frameIndex: idx + 1,
            eventNodeId: startNode.id,
            beat,
            media: resolveBeatMedia(spec, startNode, beat).media,
          }))
        : undefined
    return {
      id: route.id,
      title: route.title,
      subtitle: route.subtitle,
      badge: route.badge,
      coverAssetId: route.coverAssetId,
      coverUrl: resolveSafeAssetUrl(route.coverAssetId, 1024),
      startNodeId: route.startNodeId,
      ...(resolvedFrames ? { scriptedFrames: resolvedFrames } : {}),
      ...(route.openingChoices ? { openingChoices: route.openingChoices } : {}),
    }
  })

  const publicCommands = (spec.worldBible.commands ?? []).map((cmd) => ({
    command: cmd.command,
    label: cmd.label,
    description: cmd.description,
    badge: cmd.badge,
  }))

  return {
    worldBible: {
      premise: spec.worldBible.premise,
      rules: spec.worldBible.rules,
      toneTags: spec.worldBible.toneTags,
      writingStyle: spec.worldBible.writingStyle,
      worldClock: spec.worldBible.worldClock,
      coldOpenVideoUrl: spec.worldBible.coldOpenVideoUrl,
      personaConfig: spec.worldBible.personaConfig,
      openings: publicOpenings,
      commands: publicCommands,
    },
    castVoices: Object.fromEntries(
      Object.entries(spec.castVoices).map(([id, c]) => [
        id,
        {
          id: c.id,
          name: c.name,
          title: c.title,
          archetype: c.archetype,
          expressionAssets: c.expressionAssets,
          blinkAssetId: c.blinkAssetId,
        },
      ]),
    ),
    eventGraph: {
      startNodeId: spec.eventGraph.startNodeId,
      nodes: spec.eventGraph.nodes.map((n) => ({
        id: n.id,
        kind: n.kind,
        act: n.act,
        title: n.title,
        summary: n.summary,
        defaultBackdrop: n.defaultBackdrop,
        timeOfDay: n.timeOfDay,
        defaultBgmMood: n.defaultBgmMood,
        featuredCastIds: n.featuredCastIds,
        videoUrl: n.videoUrl,
        endingTone: n.endingTone,
      })),
      edges: spec.eventGraph.edges,
    },
    eventCgs: spec.eventCgs,
    coverTypography: spec.coverTypography,
    romanceSubGenre: spec.romanceSubGenre,
    sourceFormat: spec.sourceFormat,
    totalMediaCount:
      spec.eventCgs.length +
      Object.values(spec.castVoices).reduce(
        (sum, c) => sum + Object.keys(c.expressionAssets).length,
        0,
      ) +
      new Set(spec.eventGraph.nodes.map((n) => n.defaultBackdrop)).size,
  }
}

const SAGA_VOICE_BY_SPEAKER: Record<string, { voice: string; speed: number }> = {
  selena: { voice: 'Reyna', speed: 0.98 },
  scarlet: { voice: 'Aoi', speed: 1.05 },
  vivienne: { voice: 'Margo', speed: 0.96 },
  mirelle: { voice: 'Nina', speed: 1.0 },
  luna: { voice: 'Rina', speed: 1.08 },
  kael: { voice: 'Shane', speed: 1.0 },
  caspian: { voice: 'Hyunwoo', speed: 0.98 },
  player: { voice: 'Shane', speed: 1.0 },
}

const SAGA_TTS_EXPR_TAG: Record<string, string> = {
  teasing: '[chuckles]',
  smug: '[sarcastic]',
  smirk: '[sarcastic]',
  angry: '[stern]',
  serious: '[stern]',
  blush: '[whispering]',
  whisper: '[whispering]',
}

const SAGA_TTS_STYLE_TAG: Record<string, string | undefined> = {
  natural: undefined,
  soft: '[whispering]',
  dramatic: '[stern]',
  anime: '[excited]',
}

function pickSagaVoice(
  speaker: string | undefined,
  spec: SagaSpec,
  contentLocale = 'th',
): { voice: string; speed: number } {
  if (!speaker) return { voice: 'Reyna', speed: 1.0 }
  const direct = SAGA_VOICE_BY_SPEAKER[speaker.toLowerCase()]
  if (direct) return direct
  const cast = spec.castVoices[speaker]
  const raw = `${speaker} ${cast?.title ?? ''} ${cast?.archetype ?? ''}`.toLowerCase()
  const isMale = /(ชาย|เจ้าชาย|องค์ชาย|อาจารย์ชาย|พระเอก|prince|king|boy|man|knight)/.test(raw)
  if (contentLocale === 'ko') return { voice: isMale ? 'Hyunwoo' : 'Rina', speed: 1.0 }
  if (contentLocale === 'ja') return { voice: isMale ? 'Shane' : 'Aoi', speed: 1.02 }
  if (contentLocale === 'id') return { voice: isMale ? 'Gilang' : 'Nina', speed: 1.0 }
  if (isMale) return { voice: 'Hyunwoo', speed: 1.0 }
  return { voice: 'Aoi', speed: 1.02 }
}

async function readStreamBytes(stream: ReadableStream<Uint8Array>): Promise<Uint8Array | null> {
  const reader = stream.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > MAX_TTS_AUDIO_BYTES) return null
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  if (total === 0) return null
  const out = new Uint8Array(total)
  let offset = 0
  for (const c of chunks) {
    out.set(c, offset)
    offset += c.byteLength
  }
  return out
}

const MAX_TTS_CACHE_ITEMS = 200
const MAX_TTS_AUDIO_BYTES = 512 * 1024
const DAILY_TTS_USER_CAP = 120

export function registerSagaRoutes(
  app: Hono<{ Variables: { requestId: string } }>,
  deps: SagaRouteDeps,
) {
  const store =
    deps.sagaStore ?? (deps.pool ? createPostgresSagaStore(deps.pool) : createInMemorySagaStore())
  const locks = deps.concurrencyLocks ?? new InMemoryConcurrencyLockStore()
  const ttsCache = new Map<string, Uint8Array>()
  const ttsInFlight = new Map<string, Promise<Uint8Array | null>>()
  const ttsDailyUsage = new Map<string, number>()

  // 1. Public Saga Spec (world bible, cast, Event-Graph skeleton, collectible media catalog)
  app.get('/api/solo/:id/saga-spec', async (c) => {
    const idParsed = Slug.safeParse(c.req.param('id'))
    if (!idParsed.success) throw new AppError(400, 'BAD_REQUEST')
    const rawLocale = c.req.query('locale')
    const contentLocale = normalizeContentLocale(rawLocale) ?? 'th'
    const catalogLocale: 'th' | 'en' = contentLocale === 'th' ? 'th' : 'en'
    const found = await resolveSagaSpec(c.req.raw, idParsed.data, deps.created, catalogLocale)
    if (!found) throw new AppError(404, 'NOT_FOUND')
    const translation = await loadPublishedStoryTranslation(deps.pool, idParsed.data, contentLocale)
    const publicSaga = toPublicSagaSpec(found.spec)
    if (translation) {
      const p = translation.payload
      if (typeof p.premise === 'string' && p.premise.trim()) {
        publicSaga.worldBible.premise = p.premise.trim()
      }
      if (typeof p.coverBadge === 'string' && p.coverBadge.trim() && publicSaga.coverTypography) {
        publicSaga.coverTypography = { ...publicSaga.coverTypography, badge: p.coverBadge.trim() }
      }
    }
    return c.json({
      storyId: idParsed.data,
      storyKind: found.storyKind,
      languageSupport: resolveStoryLanguageSupport(contentLocale),
      availableContentLocales: PLANNED_PUBLIC_LOCALES,
      ...(translation
        ? {
            translation: {
              locale: translation.locale,
              title: translation.title,
              tagline: translation.tagline,
            },
          }
        : {}),
      saga: publicSaga,
    })
  })

  // 2. Load active Saga session + frame history + collectible media unlocks
  app.get('/api/solo/:id/saga-session', async (c) => {
    const idParsed = Slug.safeParse(c.req.param('id'))
    if (!idParsed.success) throw new AppError(400, 'BAD_REQUEST')
    const locale = c.req.query('locale') === 'en' ? 'en' : 'th'
    const found = await resolveSagaSpec(c.req.raw, idParsed.data, deps.created, locale)
    if (!found) throw new AppError(404, 'NOT_FOUND')

    const userId = (await deps.getUserId?.(c.req.raw)) ?? null
    if (!userId) {
      return c.json({ session: null, frames: [], lastChoices: [], unlockedMedia: [] })
    }

    const requestedSessionId = c.req.query('sessionId')
    const loaded = requestedSessionId
      ? await store.getSession(userId, requestedSessionId)
      : await store.getLatestSession(userId, idParsed.data)
    const unlockedMedia = await store.listMediaUnlocks(userId, idParsed.data)

    return c.json({
      session: loaded?.session ?? null,
      frames: loaded?.frames ?? [],
      lastChoices: loaded?.lastChoices ?? [],
      unlockedMedia,
    })
  })

  // 3. Streaming NDJSON Creative Director Turn (<600ms TTFB + Redis Lock + Coin Refund Guardrail)
  app.post('/api/solo/:id/saga-turn', async (c) => {
    const idParsed = Slug.safeParse(c.req.param('id'))
    if (!idParsed.success) throw new AppError(400, 'BAD_REQUEST')
    const body = SagaTurnRequest.safeParse(await c.req.json().catch(() => null))
    if (!body.success) throw new AppError(400, 'BAD_REQUEST')
    const req = body.data
    const found = await resolveSagaSpec(c.req.raw, idParsed.data, deps.created, req.locale)
    if (!found) throw new AppError(404, 'NOT_FOUND')

    const authUserId = (await deps.getUserId?.(c.req.raw)) ?? null
    if (!authUserId) throw new AppError(401, 'UNAUTHORIZED')

    const activeStore = store
    const effectiveUserId = authUserId
    const modelTier: SagaModelTier = req.modelTier ?? 'aurora'
    const isOpeningStart = req.action.kind === 'start'
    const ttsExtra = !isOpeningStart && req.ttsEnabled ? SAGA_TTS_COIN_COST : 0
    const coinCost = isOpeningStart ? 0 : SAGA_MODEL_COIN_COST[modelTier] + ttsExtra

    // Load or initialize session
    const loaded = req.sessionId
      ? await activeStore.getSession(effectiveUserId, req.sessionId)
      : req.action.kind !== 'start'
        ? await activeStore.getLatestSession(effectiveUserId, idParsed.data)
        : null

    let session = loaded?.session ?? null
    const recentFrames = loaded?.frames ?? []

    if (!session || req.action.kind === 'start') {
      const startAction = req.action.kind === 'start' ? req.action : undefined
      const startNodeId =
        (startAction?.startNodeId
          ? found.spec.eventGraph.nodes.find((n) => n.id === startAction.startNodeId)?.id
          : undefined) ?? found.spec.eventGraph.startNodeId
      const persona = startAction?.persona || {
        name: found.spec.worldBible.personaConfig?.defaultName ?? 'Kael',
        role: found.spec.worldBible.personaConfig?.defaultRole,
        portrait: found.spec.worldBible.personaConfig?.defaultPortrait,
      }
      session = await activeStore.createSession({
        userId: effectiveUserId,
        storyKind: found.storyKind,
        storyId: idParsed.data,
        startNodeId,
        worldClockMin: parseStartClockMinutes(found.spec.worldBible.worldClock.startTime),
        persona,
        modelTier,
      })
    }

    // Acquire distributed per-session concurrency lock (TTL 30s) to prevent double-spend / frame race
    const lockScope = 'saga'
    const lockKey = session.sessionId
    const lockToken = await locks.acquire(lockScope, lockKey, 30_000)
    if (!lockToken) {
      throw new AppError(409, 'RATE_LIMITED')
    }

    // Atomic Coin Charge (refunded automatically if stream yields <2 valid beats!)
    const idempotencyKey =
      c.req.header('x-idempotency-key') ??
      `saga:${session.sessionId}:${session.frameCount}:${Date.now()}`
    let chargedCoins = 0
    let spentPaid = 0
    let spentPromo = 0
    if (coinCost > 0 && deps.walletStore && authUserId) {
      const spend = await deps.walletStore.spendCoins({
        userId: authUserId,
        amount: coinCost,
        reason: `saga_turn:${modelTier}`,
        idempotencyKey,
        refId: `${idParsed.data}:${session.sessionId}`,
      })
      if (!spend.ok) {
        await locks.release(lockScope, lockKey, lockToken).catch(() => {})
        throw new AppError(402, 'QUOTA_EXCEEDED')
      }
      chargedCoins = coinCost
      spentPaid = spend.spentPaid ?? coinCost
      spentPromo = spend.spentPromo ?? 0
    }

    const { currentNode } = computeNextCandidateNodes(found.spec, session)
    const preloadUrls = buildNodePreloadUrls(found.spec, currentNode)
    const totalMediaCount = toPublicSagaSpec(found.spec).totalMediaCount

    // Set critical streaming headers so Nginx + Cloud Run flush every NDJSON beat immediately
    c.header('Content-Type', 'application/x-ndjson; charset=utf-8')
    c.header('Cache-Control', 'no-cache, no-transform')
    c.header('X-Accel-Buffering', 'no')

    return stream(c, async (s) => {
      const abortController = new AbortController()
      s.onAbort(() => abortController.abort())

      const writeEvent = async (ev: SagaTurnStreamEvent) => {
        if (abortController.signal.aborted) return
        await s.write(`${JSON.stringify(ev)}\n`)
      }

      const pendingWrites: Promise<void>[] = []
      try {
        await writeEvent({
          t: 'meta',
          session,
          preloadUrls,
          nodeTitle: currentNode.title,
          eventProgress: {
            unlocked: session.unlockedNodes.length,
            total: found.spec.eventGraph.nodes.length,
          },
        })

        const result = await runStreamingSagaTurn(
          {
            spec: found.spec,
            session,
            recentFrames,
            request: req,
            modelTier,
          },
          {
            apiKey: deps.env.OPENROUTER_API_KEY,
            fallbackModel: deps.env.OPENROUTER_MODEL,
            fetchFn: deps.fetchFn,
            signal: abortController.signal,
            logger: deps.logger,
            onBeat: (frame) => {
              pendingWrites.push(writeEvent({ t: 'beat', frame }))
            },
          },
        )
        await Promise.all(pendingWrites)

        // Refund coins automatically if upstream failed and had to fall back when paid
        let finalCoinsCharged = chargedCoins
        if (
          result.usedFallback &&
          chargedCoins > 0 &&
          deps.env.OPENROUTER_API_KEY &&
          deps.walletStore &&
          authUserId
        ) {
          await deps.walletStore
            .creditCoins({
              userId: authUserId,
              paidDelta: spentPaid,
              promoDelta: spentPromo,
              isRefund: true,
              reason: 'saga_turn_refund',
              idempotencyKey: `refund:${idempotencyKey}`,
              refId: `${idParsed.data}:${session.sessionId}`,
            })
            .catch(() => {})
          finalCoinsCharged = 0
        }

        const playerInput =
          req.action.kind === 'freeform'
            ? req.action.text
            : req.action.kind === 'choice'
              ? req.action.label
              : ''

        await activeStore.appendTurn({
          userId: effectiveUserId,
          session: result.nextSession,
          eventNodeId: currentNode.id,
          playerInput,
          frames: result.frames,
          choices: result.choices,
        })
        const unlockedMediaCount = await activeStore.recordMediaUnlocks(
          effectiveUserId,
          idParsed.data,
          result.unlocks,
        )

        await writeEvent({
          t: 'turn_end',
          session: result.nextSession,
          choices: result.choices,
          ...(result.unlockedNode && { unlockedNode: result.unlockedNode }),
          unlockedMediaCount,
          totalMediaCount,
          ...(result.ending && { ending: result.ending }),
          coinsCharged: finalCoinsCharged,
        })
      } catch (err) {
        let refunded = false
        if (chargedCoins > 0 && deps.walletStore && authUserId) {
          await deps.walletStore
            .creditCoins({
              userId: authUserId,
              paidDelta: spentPaid,
              promoDelta: spentPromo,
              isRefund: true,
              reason: 'saga_turn_error_refund',
              idempotencyKey: `refund:${idempotencyKey}`,
              refId: `${idParsed.data}:${session.sessionId}`,
            })
            .catch(() => {})
          refunded = true
        }
        const code =
          err instanceof Error && err.message === 'UNSAFE_PLAYER_INPUT'
            ? 'UNSAFE_INPUT'
            : 'STREAM_ERROR'
        await writeEvent({
          t: 'error',
          code,
          message:
            code === 'UNSAFE_INPUT' ? 'Input contains disallowed content' : 'Director interrupted',
          refunded,
        })
      } finally {
        await locks.release(lockScope, lockKey, lockToken).catch(() => {})
      }
    })
  })

  // 4. Copy-on-Write Fork ("แยกเส้นทาง" in O(1))
  app.post('/api/solo/:id/saga-fork', async (c) => {
    const idParsed = Slug.safeParse(c.req.param('id'))
    if (!idParsed.success) throw new AppError(400, 'BAD_REQUEST')
    const userId = (await deps.getUserId?.(c.req.raw)) ?? null
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')

    const body = SagaForkRequest.safeParse(await c.req.json().catch(() => null))
    if (!body.success) throw new AppError(400, 'BAD_REQUEST')

    const forked = await store.forkSession(userId, body.data.sessionId, body.data.frameIndex)
    if (!forked) throw new AppError(404, 'NOT_FOUND')
    return c.json(forked, 201)
  })

  // 4b. Expressive Per-Character Neural TTS (auth-gated, singleflight, 15s + retry, speed/style, 200-clip LRU)
  app.post('/api/solo/:id/saga-tts', async (c) => {
    const userId = (await deps.getUserId?.(c.req.raw)) ?? null
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')

    const idParsed = Slug.safeParse(c.req.param('id'))
    if (!idParsed.success) throw new AppError(400, 'BAD_REQUEST')
    const found = await resolveSagaSpec(c.req.raw, idParsed.data, deps.created)
    if (!found) throw new AppError(404, 'NOT_FOUND')

    const body = SagaTtsRequest.safeParse(await c.req.json().catch(() => null))
    if (!body.success) throw new AppError(400, 'BAD_REQUEST')

    const requestedLang = resolveStoryLanguageSupport(body.data.contentLocale ?? body.data.locale)
    if (!requestedLang.ttsVerified) {
      return new Response(null, {
        status: 204,
        headers: { 'X-TTS-Status': 'unverified-locale' },
      })
    }

    const apiKey = deps.env.VOICE_MODE === 'soniox' ? deps.env.SONIOX_API_KEY : undefined
    if (!apiKey) return c.body(null, 204)

    const { voice, speed: baseSpeed } = pickSagaVoice(
      body.data.speaker,
      found.spec,
      requestedLang.locale,
    )
    const finalSpeed = Math.max(
      0.75,
      Math.min(1.4, Number(((body.data.speed ?? 1.0) * baseSpeed).toFixed(2))),
    )
    const cleanText = body.data.text
      .replace(/[“”"「」『』()]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 220)
    if (!cleanText) return c.body(null, 204)

    const styleTag = body.data.style ? SAGA_TTS_STYLE_TAG[body.data.style] : undefined
    const exprTag = body.data.expression
      ? SAGA_TTS_EXPR_TAG[body.data.expression.toLowerCase()]
      : undefined
    const tag = styleTag ?? exprTag
    const spoken = tag ? `${tag} ${cleanText}` : cleanText
    const lang = /[\u0e00-\u0e7f]/.test(cleanText) ? 'th' : sttHintForLocale(requestedLang.locale)
    const cacheKey = createHash('sha256')
      .update(`${voice}:${finalSpeed}:${lang}:${spoken}`)
      .digest('hex')

    const cached = ttsCache.get(cacheKey)
    if (cached) {
      ttsCache.delete(cacheKey)
      ttsCache.set(cacheKey, cached)
      return new Response(new Uint8Array(cached), {
        status: 200,
        headers: {
          'Content-Type': 'audio/mpeg',
          'Cache-Control': 'private, max-age=86400',
          'X-TTS-Cache': 'RAM',
        },
      })
    }

    // Persistent cross-instance TTS cache (GCS FileStore): once synthesized, reloads cost $0 forever.
    const storeKey = `tts/saga/${cacheKey}.mp3`
    if (deps.files) {
      const storedStream = await deps.files.read(storeKey).catch(() => null)
      if (storedStream) {
        const storedBytes = await readStreamBytes(storedStream).catch(() => null)
        if (storedBytes) {
          if (ttsCache.size >= MAX_TTS_CACHE_ITEMS) {
            const oldest = ttsCache.keys().next().value
            if (oldest) ttsCache.delete(oldest)
          }
          ttsCache.set(cacheKey, storedBytes)
          return new Response(new Uint8Array(storedBytes), {
            status: 200,
            headers: {
              'Content-Type': 'audio/mpeg',
              'Cache-Control': 'public, max-age=31536000, immutable',
              'X-TTS-Cache': 'STORE',
            },
          })
        }
      }
    }

    // Per-user daily TTS budget guard (120 fresh syntheses/day; cache hits are free!)
    const dayKey = `${userId}:${new Date().toISOString().slice(0, 10)}`
    const usedToday = ttsDailyUsage.get(dayKey) ?? 0
    if (usedToday >= DAILY_TTS_USER_CAP) {
      throw new AppError(429, 'RATE_LIMITED')
    }
    if (ttsDailyUsage.size > 4000) ttsDailyUsage.clear()
    ttsDailyUsage.set(dayKey, usedToday + 1)

    const doFetch = deps.fetchFn ?? fetch
    let inflight = ttsInFlight.get(cacheKey)
    if (!inflight) {
      inflight = (async (): Promise<Uint8Array | null> => {
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const res = await doFetch(SONIOX_TTS_REST_URL, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${apiKey}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                model: SONIOX_TTS_MODEL,
                language: lang,
                voice,
                audio_format: 'mp3',
                speed: finalSpeed,
                silence_reduction: true,
                text: spoken,
              }),
              signal: AbortSignal.timeout(15_000),
            })
            if (!res.ok) {
              deps.logger?.warn({ status: res.status, voice, attempt }, 'saga_tts_upstream_error')
              continue
            }
            const ct = res.headers.get('content-type') ?? ''
            if (!ct.toLowerCase().startsWith('audio/')) return null
            const bytes = new Uint8Array(await res.arrayBuffer())
            if (bytes.byteLength === 0 || bytes.byteLength > MAX_TTS_AUDIO_BYTES) return null
            if (ttsCache.size >= MAX_TTS_CACHE_ITEMS) {
              const oldest = ttsCache.keys().next().value
              if (oldest) ttsCache.delete(oldest)
            }
            ttsCache.set(cacheKey, bytes)
            if (deps.files) {
              const copy = new Uint8Array(bytes.byteLength)
              copy.set(bytes)
              void deps.files.save(storeKey, copy).catch(() => {})
            }
            return bytes
          } catch {
            // retry once on transient network/timeout
          }
        }
        return null
      })().finally(() => {
        ttsInFlight.delete(cacheKey)
      })
      ttsInFlight.set(cacheKey, inflight)
    }

    const bytes = await inflight
    if (!bytes) return c.body(null, 204)
    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'private, max-age=86400',
        'X-TTS-Cache': 'MISS',
      },
    })
  })

  // 5. Public Interactive Frame-Clip Reels feed (Home Reels strip & Creator Profiles)
  app.get('/api/frame-clips', async (c) => {
    const creatorId = c.req.query('creatorId') || undefined
    const storyId = c.req.query('storyId') || undefined
    const limit = Number(c.req.query('limit') ?? '24')
    const viewerUserId = (await deps.getUserId?.(c.req.raw)) ?? null
    const clips = await store.listPublicClips({
      creatorId,
      storyId,
      viewerUserId,
      limit: Number.isFinite(limit) ? limit : 24,
    })
    return c.json({ clips })
  })

  // 6. Publish a Server-Derived 4-60 Frame Interactive Clip Reel
  app.post('/api/frame-clips', async (c) => {
    const userId = (await deps.getUserId?.(c.req.raw)) ?? null
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')

    const raw = await c.req.json().catch(() => null)
    const body = CreateFrameClipRequest.safeParse(raw)
    if (!body.success) throw new AppError(400, 'BAD_REQUEST')

    const loaded = await store.getSession(userId, body.data.sessionId)
    if (!loaded) throw new AppError(404, 'NOT_FOUND')
    const found = await resolveSagaSpec(c.req.raw, loaded.session.storyId, deps.created)
    const storyKind = found?.storyKind ?? 'catalog'

    const clip = await store.createFrameClip(userId, {
      ...body.data,
      storyKind,
      storyId: loaded.session.storyId,
    })
    if (!clip) throw new AppError(400, 'BAD_REQUEST')
    return c.json({ clip }, 201)
  })

  // 7. Heart / Unheart Frame-Clip Reels
  app.put('/api/frame-clips/:id/heart', async (c) => {
    const userId = (await deps.getUserId?.(c.req.raw)) ?? null
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')
    const result = await store.toggleClipHeart(userId, c.req.param('id'), true)
    if (!result) throw new AppError(404, 'NOT_FOUND')
    return c.json(result)
  })

  app.delete('/api/frame-clips/:id/heart', async (c) => {
    const userId = (await deps.getUserId?.(c.req.raw)) ?? null
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')
    const result = await store.toggleClipHeart(userId, c.req.param('id'), false)
    if (!result) throw new AppError(404, 'NOT_FOUND')
    return c.json(result)
  })

  // Silence unused import warning for Locale if strict
  void Locale
}
