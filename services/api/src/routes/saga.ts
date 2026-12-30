import {
  CreateFrameClipRequest,
  Locale,
  SAGA_MODEL_COIN_COST,
  SagaForkRequest,
  type SagaModelTier,
  type SagaSpec,
  SagaTurnRequest,
  type SagaTurnStreamEvent,
  Slug,
} from '@ep/contracts'
import { getCatalogSagaById } from '@ep/scenarios'
import type { Hono } from 'hono'
import { stream } from 'hono/streaming'
import type { Pool } from 'pg'
import {
  type ConcurrencyLockStore,
  InMemoryConcurrencyLockStore,
} from '../adapters/distributedLimits.ts'
import {
  createInMemorySagaStore,
  createPostgresSagaStore,
  type SagaStore,
} from '../adapters/sagaStore.ts'
import type { WalletStore } from '../domain/billing.ts'
import {
  buildNodePreloadUrls,
  computeNextCandidateNodes,
  parseStartClockMinutes,
  runStreamingSagaTurn,
} from '../domain/sagaDirector.ts'
import type { ApiEnv } from '../lib/env.ts'
import { AppError } from '../lib/errors.ts'
import type { Logger } from '../lib/logger.ts'
import type { CreatedStorySource } from './createdStories.ts'

export interface SagaRouteDeps {
  env: ApiEnv
  pool?: Pool | undefined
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
): Promise<{ storyKind: 'catalog' | 'story'; spec: SagaSpec } | null> {
  const catalogSpec = getCatalogSagaById(storyId)
  if (catalogSpec) return { storyKind: 'catalog', spec: catalogSpec }
  if (created?.find) {
    const made = await created.find(req, storyId).catch(() => null)
    if (made && 'saga' in made.story && made.story.saga) {
      return { storyKind: 'story', spec: made.story.saga }
    }
  }
  return null
}

/** Strips server-only secret directorBriefs before sending Saga structure to clients. */
function toPublicSagaSpec(spec: SagaSpec) {
  return {
    worldBible: spec.worldBible,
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
        endingTone: n.endingTone,
      })),
      edges: spec.eventGraph.edges,
    },
    eventCgs: spec.eventCgs,
    coverTypography: spec.coverTypography,
    totalMediaCount:
      spec.eventCgs.length +
      Object.values(spec.castVoices).reduce(
        (sum, c) => sum + Object.keys(c.expressionAssets).length,
        0,
      ) +
      new Set(spec.eventGraph.nodes.map((n) => n.defaultBackdrop)).size,
  }
}

export function registerSagaRoutes(
  app: Hono<{ Variables: { requestId: string } }>,
  deps: SagaRouteDeps,
) {
  const store =
    deps.sagaStore ?? (deps.pool ? createPostgresSagaStore(deps.pool) : createInMemorySagaStore())
  const guestStore = createInMemorySagaStore()
  const locks = deps.concurrencyLocks ?? new InMemoryConcurrencyLockStore()

  // 1. Public Saga Spec (world bible, cast, 60-node Event-Graph skeleton, collectible media catalog)
  app.get('/api/solo/:id/saga-spec', async (c) => {
    const idParsed = Slug.safeParse(c.req.param('id'))
    if (!idParsed.success) throw new AppError(400, 'BAD_REQUEST')
    const found = await resolveSagaSpec(c.req.raw, idParsed.data, deps.created)
    if (!found) throw new AppError(404, 'NOT_FOUND')
    return c.json({
      storyId: idParsed.data,
      storyKind: found.storyKind,
      saga: toPublicSagaSpec(found.spec),
    })
  })

  // 2. Load active Saga session + frame history + collectible media unlocks
  app.get('/api/solo/:id/saga-session', async (c) => {
    const idParsed = Slug.safeParse(c.req.param('id'))
    if (!idParsed.success) throw new AppError(400, 'BAD_REQUEST')
    const found = await resolveSagaSpec(c.req.raw, idParsed.data, deps.created)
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
    const found = await resolveSagaSpec(c.req.raw, idParsed.data, deps.created)
    if (!found) throw new AppError(404, 'NOT_FOUND')

    const body = SagaTurnRequest.safeParse(await c.req.json().catch(() => null))
    if (!body.success) throw new AppError(400, 'BAD_REQUEST')
    const req = body.data

    const authUserId = (await deps.getUserId?.(c.req.raw)) ?? null
    const isGuest = !authUserId
    const activeStore = isGuest ? guestStore : store
    const effectiveUserId = authUserId ?? 'guest:ephemeral'
    const modelTier: SagaModelTier = isGuest ? 'spark' : (req.modelTier ?? 'aurora')
    const isOpeningStart = req.action.kind === 'start'
    const coinCost = isGuest || isOpeningStart ? 0 : SAGA_MODEL_COIN_COST[modelTier]

    // Load or initialize session (guests use ephemeral in-memory store so they never pollute Postgres)
    const loaded = req.sessionId
      ? await activeStore.getSession(effectiveUserId, req.sessionId)
      : !isGuest && req.action.kind !== 'start'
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
