import type { SoloTurnResponse } from '@ep/contracts'
import { loadClipRules, loadDrawRules, loadPlans } from '@ep/scenarios'
import type { MiddlewareHandler } from 'hono'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { cors } from 'hono/cors'
import type { ChatPurse } from './adapters/chatPurse.ts'
import type { DailyCaps } from './adapters/dailyCaps.ts'
import type { UserDailyQuotaStore } from './adapters/dailyQuotas.ts'
import {
  type ConcurrencyLockStore,
  InMemoryConcurrencyLockStore,
  InMemoryRateLimiterStore,
  type RateLimiterStore,
  rateLimitHeaders,
} from './adapters/distributedLimits.ts'
import { createFileStore, type FileStore } from './adapters/fileStore.ts'
import { publishTurnRequest } from './adapters/pubsubPublish.ts'
import {
  InMemoryPushSubscriptionStore,
  type PushSubscriptionStore,
} from './adapters/pushSubscriptions.ts'
import { SoloWatchHub } from './adapters/soloWatch.ts'
import { storyProgress } from './adapters/storyProgress.ts'
import {
  createInMemoryPushGuardStore,
  type PushGuardStore,
  WebPushDispatcher,
} from './adapters/webPush.ts'
import { createOrderBook, type OrderResultStore } from './domain/appOrders.ts'
import { type ClientIpOptions, extractClientIp } from './domain/clientIp.ts'
import { forgetVoice } from './domain/clonedVoices.ts'
import { createDrawer } from './domain/drawer.ts'
import { createFilmer } from './domain/filmer.ts'
import { buildReadinessReport, type ProbeResult } from './domain/health.ts'
import { InMemoryLiveMeterLeaseStore, type LiveMeterLeaseStore } from './domain/liveTalk.ts'
import { clearClips } from './domain/ownClips.ts'
import { clearPictures } from './domain/ownPictures.ts'
import { planOf } from './domain/plan.ts'
import type { DistributedIdempotencyStore } from './domain/redisGuard.ts'
import { withVoices } from './domain/roomStory.ts'
import { DEFAULT_MAX_BODY_BYTES, matchRoutePolicy } from './domain/routePolicy.ts'
import { isAllowedMutationOrigin, sanitizeRequestId } from './domain/security.ts'
import { whyNotForPlayers } from './domain/storyCheck.ts'
import { type Bulkhead, createBulkhead } from './lib/bulkhead.ts'
import type { ApiEnv } from './lib/env.ts'
import { AppError } from './lib/errors.ts'
import type { Logger } from './lib/logger.ts'
import { createSseSlotTracker } from './lib/sseSlots.ts'
import { resolveTraceContext } from './lib/trace.ts'
import { type AccountRouteDeps, registerAccountRoutes } from './routes/account.ts'
import { registerAgeRoutes } from './routes/age.ts'
import { type BillingRouteDeps, registerBillingRoutes } from './routes/billing.ts'
import { registerBuildJobRoutes } from './routes/buildJobs.ts'
import { registerCardRoutes } from './routes/cards.ts'
import { registerCatalogRoutes } from './routes/catalog.ts'
import { registerCommentRoutes } from './routes/comments.ts'
import { type ConnectorRouteDeps, registerConnectorRoutes } from './routes/connector.ts'
import {
  createdStorySource,
  findPartyStory,
  findPublishedStory,
  registerCreatedStoryRoutes,
} from './routes/createdStories.ts'
import { registerCreatorAssetRoutes } from './routes/creatorAssets.ts'
import { registerCreatorRoutes } from './routes/creators.ts'
import { registerCustomCardRoutes } from './routes/customCards.ts'
import { registerDrawRoutes } from './routes/draw.ts'
import { findPublishedEpisode, registerEpisodeRoutes } from './routes/episodes.ts'
import { registerCreatorEventsRoutes } from './routes/events.ts'
import { registerLibraryRoutes } from './routes/library.ts'
import { type LiveTalkRouteDeps, registerLiveTalkRoutes } from './routes/liveTalk.ts'
import { registerOgRoutes } from './routes/og.ts'
import { registerOnboardingRoutes } from './routes/onboarding.ts'
import { createTill } from './routes/paidOrder.ts'
import { registerPlanRoutes } from './routes/plan.ts'
import { registerPushRoutes } from './routes/push.ts'
import { registerRecordingRoutes } from './routes/recording.ts'
import { registerRecordingLevelRoute } from './routes/recordingLevel.ts'
import { persistMatchResults, registerResultsRoutes } from './routes/results.ts'
import { registerRoomDoorRoutes } from './routes/roomDoor.ts'
import { registerRoomRoutes } from './routes/rooms.ts'
import { registerSagaRoutes } from './routes/saga.ts'
import { registerSocialRoutes } from './routes/social.ts'
import { registerSoloRoutes } from './routes/solo.ts'
import { registerSoloWatchRoutes } from './routes/soloWatch.ts'
import { type RoomRealtimeDeps, registerRoomSseRoutes } from './routes/sse.ts'
import { registerStillHereRoute } from './routes/stillHere.ts'
import { registerStoryChatRoutes } from './routes/storyChat.ts'
import { registerStoryExtrasRoutes } from './routes/storyExtras.ts'
import { registerStoryListingRoutes } from './routes/storyListings.ts'
import { registerVoiceRoutes } from './routes/voice.ts'
import { registerVoiceCloneRoutes, type VoiceCloneRouteDeps } from './routes/voiceClone.ts'
import { registerVoteRoutes } from './routes/votes.ts'

export type AppDeps = {
  env: ApiEnv
  logger: Logger
  pool?: import('pg').Pool
  checkPostgres: () => Promise<ProbeResult>
  checkRedis: () => Promise<ProbeResult>
  checkWorkerHeartbeat?: () => Promise<number | null>
  orderResultStore?: OrderResultStore
  authHandler: (req: Request) => Promise<Response> | Response
  fetchFn?: typeof fetch
  chatPurse?: ChatPurse
  dailyCaps?: DailyCaps
  userQuotas?: UserDailyQuotaStore
  liveMeterLeases?: LiveMeterLeaseStore
  /** Distributed perimeter rate limiter (Redis in prod, bounded in-memory default in tests). */
  rateLimiter?: RateLimiterStore
  /** Fast per-instance in-memory limiter for global:ip and public_read tiers (cuts Redis burn ~85%). */
  edgeRateLimiter?: RateLimiterStore
  /** Distributed per-user concurrency lock for long AI jobs (Redis in prod, in-memory in tests). */
  concurrencyLocks?: ConcurrencyLockStore
  /** Limits concurrent public feed DB queries so pg.Pool(max=5) stays available for writes/auth. */
  publicReadBulkhead?: Bulkhead
  /** Memoization window for /readyz probes in ms (defaults to 2000ms in production, 0 in test/dev). */
  readyCacheMs?: number
  /** Where people's own pictures are kept. The bucket, unless a test brings its own. */
  files?: FileStore
  liveTalk?: Omit<LiveTalkRouteDeps, 'env'>
  billing?: Omit<BillingRouteDeps, 'env'>
  voiceClone?: Omit<VoiceCloneRouteDeps, 'env'>
  account?: AccountRouteDeps
  connector?: Pick<ConnectorRouteDeps, 'auth'>
  roomRealtime?: RoomRealtimeDeps
  soloWatchHub?: SoloWatchHub
  pushStore?: PushSubscriptionStore
  pushGuards?: PushGuardStore
  pushDispatcher?: WebPushDispatcher
  inboxIdempotencyStore?: DistributedIdempotencyStore
}

type AppVariables = {
  requestId: string
}

export function createApp(deps: AppDeps) {
  const app = new Hono<{ Variables: AppVariables }>()
  const allowedOrigins = [...new Set([deps.env.APP_ORIGIN, deps.env.BETTER_AUTH_URL])]
  const isProd = deps.env.NODE_ENV === 'production'
  const ipOptions: ClientIpOptions = {
    proxySecret: deps.env.INTERNAL_PROXY_SECRET,
    isProd,
  }
  const rateLimiter = deps.rateLimiter ?? new InMemoryRateLimiterStore()
  const concurrencyLocks = deps.concurrencyLocks ?? new InMemoryConcurrencyLockStore()
  const publicReadBulkhead = deps.publicReadBulkhead ?? createBulkhead(deps.env.PUBLIC_DB_BULKHEAD)
  const sseSlots = createSseSlotTracker(
    deps.roomRealtime?.maxConnectionsPerInstance ?? deps.env.MAX_SSE_PER_INSTANCE,
  )
  const readyCacheMs = deps.readyCacheMs ?? (isProd ? 2_000 : 0)
  const bodyLimiters = new Map<number, MiddlewareHandler>()
  const getBodyLimiter = (maxSize: number): MiddlewareHandler => {
    let mw = bodyLimiters.get(maxSize)
    if (!mw) {
      mw = bodyLimit({
        maxSize,
        onError: () => {
          throw new AppError(413, 'BAD_REQUEST')
        },
      })
      bodyLimiters.set(maxSize, mw)
    }
    return mw
  }
  const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

  app.use('*', async (c, next) => {
    const start = performance.now()
    const requestId = sanitizeRequestId(c.req.header('x-request-id'))
    const trace = resolveTraceContext(c.req.header('traceparent'))
    c.set('requestId', requestId)
    c.header('X-Request-Id', requestId)
    c.header('traceparent', trace.traceparent)
    c.header('X-Content-Type-Options', 'nosniff')
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin')
    c.header('Content-Security-Policy', "frame-ancestors 'none'")
    if (isProd) {
      c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
    }
    await next()
    if (c.res.status >= 400) {
      c.res.headers.set('Cache-Control', 'no-store')
    }
    deps.logger.info({
      requestId,
      traceId: trace.traceId,
      method: c.req.method,
      path: c.req.path,
      status: c.res.status,
      durationMs: Math.round(performance.now() - start),
    })
  })

  app.use(
    '/api/*',
    cors({
      origin: (origin) => (allowedOrigins.includes(origin) ? origin : ''),
      allowHeaders: ['Content-Type', 'Authorization', 'X-Idempotency-Key', 'traceparent'],
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      credentials: true,
    }),
  )

  app.use('/api/*', async (c, next) => {
    const allowed = isAllowedMutationOrigin({
      method: c.req.method,
      origin: c.req.header('origin'),
      secFetchSite: c.req.header('sec-fetch-site'),
      hasCookie: Boolean(c.req.header('cookie')),
      allowedOrigins,
    })
    if (!allowed) {
      throw new AppError(403, 'CSRF_ORIGIN_MISMATCH')
    }
    await next()
  })

  // Global perimeter guard: use local O(1) memory limiter for high-volume global/public-read tiers
  // (cutting Redis command burn by ~80-85%) while keeping distributed Redis limiter for auth/write/billing.
  const GLOBAL_IP_LIMIT_PER_MIN = 3600
  const UNKNOWN_404_LIMIT_PER_MIN = 60
  const MINUTE_MS = 60_000
  const MAX_PRE_AUTH_BUFFER_BYTES = 1_000_000
  const edgeRateLimiter = deps.edgeRateLimiter ?? rateLimiter

  const perimeterGuard: MiddlewareHandler<{ Variables: AppVariables }> = async (c, next) => {
    const method = c.req.method.toUpperCase()
    if (method === 'OPTIONS') {
      await next()
      return
    }
    const policy = matchRoutePolicy(method, c.req.path)
    if (policy?.tier !== 'health') {
      const ip = extractClientIp(c.req.raw, ipOptions)
      const globalVerdict = await edgeRateLimiter.consume(
        'global:ip',
        ip,
        GLOBAL_IP_LIMIT_PER_MIN,
        MINUTE_MS,
      )
      if (!globalVerdict.allowed) {
        throw new AppError(429, 'RATE_LIMITED', undefined, rateLimitHeaders(globalVerdict))
      }
      const routeLimit = policy
        ? policy.rateLimit
        : { limit: UNKNOWN_404_LIMIT_PER_MIN, windowMs: MINUTE_MS }
      if (routeLimit) {
        const bucket = policy ? `${policy.tier}:${policy.method}:${policy.path}` : 'unknown:404'
        const limiter =
          policy && !MUTATING_METHODS.has(method) && policy.tier === 'public_read'
            ? edgeRateLimiter
            : rateLimiter
        const verdict = await limiter.consume(bucket, ip, routeLimit.limit, routeLimit.windowMs)
        for (const [k, v] of Object.entries(rateLimitHeaders(verdict))) {
          c.header(k, v)
        }
        if (!verdict.allowed) {
          throw new AppError(429, 'RATE_LIMITED', undefined, rateLimitHeaders(verdict))
        }
      }
    }
    if (MUTATING_METHODS.has(method)) {
      const maxBytes = policy?.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES
      // Multi-MB media upload routes authenticate FIRST before reading chunked streams to prevent unauth OOM.
      if (maxBytes > MAX_PRE_AUTH_BUFFER_BYTES) {
        const declared = Number(c.req.header('content-length'))
        if (Number.isFinite(declared) && declared > maxBytes) {
          throw new AppError(413, 'BAD_REQUEST')
        }
        await next()
        return
      }
      await getBodyLimiter(maxBytes)(c, next)
      return
    }
    await next()
  }

  app.use('/api/*', perimeterGuard)
  app.use('/.well-known/*', perimeterGuard)

  const buildId = process.env.EP_BUILD_SHA || process.env.K_REVISION || 'dev'
  app.get('/healthz', (c) => c.json({ ok: true, buildId, ts: new Date().toISOString() }))
  app.get('/api/healthz', (c) => c.json({ ok: true, buildId, ts: new Date().toISOString() }))

  type ReadinessReport = ReturnType<typeof buildReadinessReport>
  let readyCached: { expiresAt: number; report: ReadinessReport } | null = null
  let readyInFlight: Promise<ReadinessReport> | null = null
  const computeReadiness = async (): Promise<ReadinessReport> => {
    const [postgres, redis, workerHeartbeatAgeSec] = await Promise.all([
      deps.checkPostgres(),
      deps.checkRedis(),
      deps.checkWorkerHeartbeat
        ? deps.checkWorkerHeartbeat().catch(() => null)
        : Promise.resolve(undefined),
    ])
    return buildReadinessReport({
      postgres,
      redis,
      llmMode: deps.env.LLM_MODE,
      voiceMode: deps.env.VOICE_MODE,
      flags: deps.env.flags,
      googleAuthEnabled: deps.env.googleAuthEnabled,
      ...(workerHeartbeatAgeSec !== undefined && { workerHeartbeatAgeSec }),
    })
  }

  app.get('/readyz', async (c) => {
    if (readyCacheMs <= 0) {
      const report = await computeReadiness()
      return c.json(report, report.ok ? 200 : 503)
    }
    const now = Date.now()
    if (readyCached && readyCached.expiresAt > now) {
      return c.json(readyCached.report, readyCached.report.ok ? 200 : 503)
    }
    if (!readyInFlight) {
      readyInFlight = computeReadiness()
        .then((report) => {
          readyCached = { expiresAt: Date.now() + readyCacheMs, report }
          return report
        })
        .finally(() => {
          readyInFlight = null
        })
    }
    const report = await readyInFlight
    return c.json(report, report.ok ? 200 : 503)
  })

  app.get('/api/config', (c) =>
    c.json({
      flags: deps.env.flags,
      auth: {
        emailPassword: true,
        google: deps.env.googleAuthEnabled,
        mail: Boolean(deps.env.EMAIL_FROM),
      },
      modes: {
        llm: deps.env.LLM_MODE,
        voice: deps.env.VOICE_MODE,
      },
    }),
  )

  app.on(['GET', 'POST'], '/api/auth/*', (c) => {
    // Strip any caller-supplied x-ep-client-ip and stamp the verified IP for Better Auth rate limits.
    const verifiedIp = extractClientIp(c.req.raw, ipOptions)
    const headers = new Headers(c.req.raw.headers)
    headers.set('x-ep-client-ip', verifiedIp)
    const req = new Request(c.req.raw, { headers })
    return deps.authHandler(req)
  })

  const roomStore = deps.roomRealtime?.store
  const sharedIsPlayerRevoked =
    deps.liveTalk?.isPlayerRevoked ??
    (roomStore
      ? (code: string, playerId: string) => roomStore.isPlayerKicked(code, playerId)
      : undefined)

  registerVoiceRoutes(app, {
    env: deps.env,
    fetchFn: deps.fetchFn,
    rateLimiter,
    isPlayerRevoked: sharedIsPlayerRevoked,
  })
  const { STORY_VOICE_BUCKET: bucket } = deps.env
  const files = deps.files ?? (bucket ? createFileStore(bucket, deps.fetchFn) : undefined)
  const getUserId = deps.billing?.getAuthUserId
  const walletStore = deps.billing?.walletStore
  const pushStore = deps.pushStore ?? new InMemoryPushSubscriptionStore()
  const vapidConfig =
    deps.env.VAPID_PUBLIC_KEY && deps.env.VAPID_PRIVATE_KEY && deps.env.VAPID_SUBJECT
      ? {
          publicKey: deps.env.VAPID_PUBLIC_KEY,
          privateKey: deps.env.VAPID_PRIVATE_KEY,
          subject: deps.env.VAPID_SUBJECT,
        }
      : undefined
  const pushDispatcher =
    deps.pushDispatcher ??
    new WebPushDispatcher({
      store: pushStore,
      vapid: vapidConfig,
      guards: deps.pushGuards ?? createInMemoryPushGuardStore(),
      fetchFn: deps.fetchFn,
      logger: deps.logger,
      gcpProjectId: deps.env.GCP_PROJECT_ID,
      pubsubTopic: deps.env.PUBSUB_PUSH_TOPIC,
      usePubSub: Boolean(
        deps.env.NODE_ENV === 'production' &&
          deps.env.GCP_PROJECT_ID &&
          deps.env.PUSH_DISPATCH_SECRET,
      ),
    })
  const apiRole = deps.env.API_ROLE
  const includeRealtime = apiRole === 'all' || apiRole === 'realtime'
  const includeStudio = apiRole === 'all' || apiRole === 'studio'

  const expectedPushOidcEmail =
    deps.env.PUSH_OIDC_SA_EMAIL ??
    (deps.env.GCP_PROJECT_ID
      ? `sa-ep-api@${deps.env.GCP_PROJECT_ID}.iam.gserviceaccount.com`
      : undefined)
  registerPushRoutes(app, {
    store: pushStore,
    dispatcher: pushDispatcher,
    getAuthUserId: getUserId,
    dispatchSecret: deps.env.PUSH_DISPATCH_SECRET,
    expectedOidcEmail: expectedPushOidcEmail,
    fetchFn: deps.fetchFn,
    rateLimiter,
  })
  if (includeStudio) {
    registerVoiceCloneRoutes(app, {
      env: deps.env,
      files,
      walletStore,
      getAuthUserId: getUserId,
      fetchFn: deps.fetchFn,
      rateLimiter,
      push: pushDispatcher,
      ...deps.voiceClone,
    })
  }
  const liveMeterLeases = deps.liveMeterLeases ?? new InMemoryLiveMeterLeaseStore()
  registerBillingRoutes(app, {
    env: deps.env,
    fetchFn: deps.fetchFn,
    liveMeterLeases,
    rateLimiter,
    ...deps.billing,
  })
  registerCatalogRoutes(app, { pool: deps.pool, ipOptions })
  registerOgRoutes(app)
  const plans = loadPlans()
  const limitsOf = async (user: string) =>
    plans[walletStore ? planOf(await walletStore.getOrInitWallet(user)) : 'free']
  if (walletStore && getUserId)
    registerPlanRoutes(app, { pool: deps.pool, walletStore, getAuthUserId: getUserId })
  registerCreatedStoryRoutes(app, {
    pool: deps.pool,
    getAuthUserId: getUserId,
    limitsOf,
    createEnabled: deps.env.flags.createMode === 'on',
    rateLimiter,
    publicReadBulkhead,
    openRouterApiKey: deps.env.OPENROUTER_API_KEY,
    fetchFn: deps.fetchFn,
    walletStore: deps.billing?.walletStore,
    whyNot: (story, requestId) =>
      whyNotForPlayers(story, {
        env: deps.env,
        fetchFn: deps.fetchFn,
        onFailure: (reason) => deps.logger.warn({ requestId, reason }, 'story_check_failed'),
      }),
    clearPictures: async (user, story, requestId) => {
      if (!deps.pool) return []
      const onFailure = (reason: string) =>
        deps.logger.warn({ requestId, reason }, 'picture_check_failed')
      const check = { pool: deps.pool, files, env: deps.env, fetchFn: deps.fetchFn, onFailure }
      await clearClips(check, user, story)
      return clearPictures(check, user, story)
    },
  })
  if (deps.pool && getUserId) {
    const { pool, env } = deps
    registerAgeRoutes(app, { pool, getUserId })
    const { STORY_REVIEWERS: reviewers, ROOM_TOKEN_SECRET: secret } = env
    registerStoryListingRoutes(app, {
      pool,
      getUserId,
      reviewers,
      secret,
      rateLimiter,
      publicReadBulkhead,
      ipOptions,
      push: pushDispatcher,
    })
    registerCreatorRoutes(app, {
      pool,
      getUserId,
      walletStore: deps.billing?.walletStore,
      publicReadBulkhead,
    })
  }
  registerLibraryRoutes(app, {
    pool: deps.pool,
    files,
    getAuthUserId: getUserId,
    limitsOf,
    rateLimiter,
  })
  const drawRules = loadDrawRules()
  const clipRules = loadClipRules()
  const making = deps.pool &&
    files && {
      env: deps.env,
      logger: deps.logger,
      fetchFn: deps.fetchFn ?? fetch,
      pool: deps.pool,
      files,
      limitsOf,
    }
  const drawer = making ? createDrawer({ ...making, rules: drawRules }) : null
  const filmer = making ? createFilmer({ ...making, rules: clipRules }) : null
  const workshop = drawer && filmer ? { drawer, drawRules, filmer, clipRules } : undefined
  const till = deps.chatPurse &&
    deps.billing?.walletStore && { purse: deps.chatPurse, walletStore: deps.billing.walletStore }
  if (workshop && getUserId && till)
    registerDrawRoutes(app, {
      ...workshop,
      ...till,
      getAuthUserId: getUserId,
      concurrencyLocks,
      rateLimiter,
    })
  const progress = deps.pool ? storyProgress(deps.pool) : undefined
  registerSoloRoutes(app, {
    env: deps.env,
    logger: deps.logger,
    fetchFn: deps.fetchFn,
    getUserId,
    created: deps.pool && getUserId ? createdStorySource(deps.pool, getUserId) : undefined,
    progress,
    dailyCaps: deps.dailyCaps,
    walletStore,
    userQuotas: deps.userQuotas,
    rateLimiter,
    ipOptions,
    onActivePlay: (userId) => {
      void pushDispatcher.markUserActivePlay(userId)
    },
  })
  registerStoryExtrasRoutes(app, {
    env: deps.env,
    pool: deps.pool,
    progress,
    getUserId,
    fetchFn: deps.fetchFn,
    logger: deps.logger,
    ipOptions,
    rateLimiter,
    publicReadBulkhead,
    push: pushDispatcher,
    walletStore: deps.billing?.walletStore,
    userQuotas: deps.userQuotas,
    idempotencyStore: deps.inboxIdempotencyStore,
  })
  if (includeRealtime) {
    registerSoloWatchRoutes(app, {
      hub: deps.soloWatchHub ?? new SoloWatchHub({ logger: deps.logger }),
      secret: deps.env.ROOM_TOKEN_SECRET,
      maxConnectionsPerInstance: deps.env.MAX_SSE_PER_INSTANCE,
      sseSlots,
      rateLimiter,
      ipOptions,
    })
  }
  if (includeStudio) {
    registerStoryChatRoutes(app, {
      env: deps.env,
      logger: deps.logger,
      fetchFn: deps.fetchFn,
      pool: deps.pool,
      purse: deps.chatPurse,
      walletStore: deps.billing?.walletStore,
      getAuthUserId: getUserId,
      concurrencyLocks,
      rateLimiter,
      workshop,
    })
    registerBuildJobRoutes(app, {
      env: deps.env,
      pool: deps.pool,
      files,
      walletStore: deps.billing?.walletStore,
      workshop,
      getAuthUserId: getUserId,
      rateLimiter,
      fetchFn: deps.fetchFn,
      logger: deps.logger,
    })
    if (deps.connector && deps.pool && getUserId && deps.billing?.walletStore) {
      registerConnectorRoutes(app, {
        env: deps.env,
        auth: deps.connector.auth,
        pool: deps.pool,
        limitsOf,
        making: workshop &&
          till && {
            workshop,
            orders: createOrderBook(createTill(till), undefined, deps.orderResultStore),
          },
        orderResultStore: deps.orderResultStore,
        getAuthUserId: getUserId,
        rateLimiter,
        logger: deps.logger,
      })
    }
  }
  registerCreatorAssetRoutes(app, {
    pool: deps.pool,
    files,
    getUserId,
    rateLimiter,
    publicReadBulkhead,
  })
  registerSocialRoutes(app, {
    pool: deps.pool,
    getUserId,
    rateLimiter,
    publicReadBulkhead,
    reportSecret: deps.env.BETTER_AUTH_SECRET,
  })
  registerOnboardingRoutes(app, {
    pool: deps.pool,
    walletStore: deps.billing?.walletStore,
    ipOptions,
    getUserId,
  })
  registerCreatorEventsRoutes(app, {
    pool: deps.pool,
    getUserId,
  })
  registerSagaRoutes(app, {
    env: deps.env,
    pool: deps.pool,
    files,
    walletStore: deps.billing?.walletStore,
    concurrencyLocks,
    created: deps.pool && getUserId ? createdStorySource(deps.pool, getUserId) : undefined,
    getUserId,
    fetchFn: deps.fetchFn,
    logger: deps.logger,
  })
  registerEpisodeRoutes(app, {
    pool: deps.pool,
    getAuthUserId: deps.billing?.getAuthUserId,
    createEnabled: deps.env.flags.createMode === 'on',
    publicReadBulkhead,
  })
  registerAccountRoutes(app, {
    pool: deps.pool,
    grantSecret: deps.env.BETTER_AUTH_SECRET,
    stripe: deps.env.STRIPE_SECRET_KEY
      ? { secretKey: deps.env.STRIPE_SECRET_KEY, fetchFn: deps.fetchFn }
      : undefined,
    files,
    forgetVoice: (voiceId) =>
      forgetVoice(voiceId, {
        sonioxApiKey: deps.env.VOICE_MODE === 'soniox' ? deps.env.SONIOX_API_KEY : undefined,
        files,
        fetchFn: deps.fetchFn,
      }),
    rateLimiter,
    getAuthUserId: deps.billing?.getAuthUserId,
    ...deps.account,
  })
  if (includeRealtime) {
    registerLiveTalkRoutes(app, {
      env: deps.env,
      walletStore: deps.billing?.walletStore,
      getAuthUserId: getUserId,
      liveMeterLeases,
      fetchFn: deps.fetchFn,
      rateLimiter,
      getParticipantCount: deps.roomRealtime
        ? async (roomCode) =>
            (await deps.roomRealtime?.store.getSnapshot(roomCode))?.players.length ?? 1
        : undefined,
      ...deps.liveTalk,
      isPlayerRevoked: sharedIsPlayerRevoked,
    })
  }
  if (includeRealtime && deps.roomRealtime) {
    const { pool } = deps
    const { VOICE_MODE, SONIOX_API_KEY, ROOM_TOKEN_SECRET } = deps.env
    const hasVoice = VOICE_MODE === 'soniox' && SONIOX_API_KEY !== undefined
    const storyMaps = pool && {
      find: (slug: string, version?: number) => findPublishedStory(pool, slug, version),
      speak: hasVoice
        ? withVoices(ROOM_TOKEN_SECRET)
        : (_map: unknown, { beats }: SoloTurnResponse) => beats,
    }
    const { openRooms } = deps.roomRealtime
    if (openRooms) {
      registerRoomDoorRoutes(app, { ...deps.roomRealtime, openRooms, rateLimiter, ipOptions })
      registerStillHereRoute(app, { ...deps.roomRealtime, openRooms, rateLimiter, ipOptions })
    }
    registerRoomRoutes(app, {
      ...deps.roomRealtime,
      rateLimiter,
      ipOptions,
      ...(pool && {
        findEpisode: (slug: string) => findPublishedEpisode(pool, slug),
        findStory: (slug: string) => findPartyStory(pool, slug),
        storyMaps,
      }),
    })
    registerCardRoutes(app, { ...deps.roomRealtime, rateLimiter })
    registerCustomCardRoutes(app, { ...deps.roomRealtime, rateLimiter })
    const env = deps.env
    const gcsUpload =
      env.GCS_AUDIO_BUCKET && env.GCS_SIGNER_EMAIL
        ? {
            bucket: env.GCS_AUDIO_BUCKET,
            signerEmail: env.GCS_SIGNER_EMAIL,
            privateKeyPem: env.GCS_SIGNER_PRIVATE_KEY,
            appOrigin: env.APP_ORIGIN,
            nodeEnv: env.NODE_ENV,
            fetchFn: deps.fetchFn ?? fetch,
          }
        : undefined
    const ttsBucket = env.GCS_TTS_BUCKET ?? env.GCS_AUDIO_BUCKET
    const ttsFileStore = ttsBucket ? createFileStore(ttsBucket, deps.fetchFn ?? fetch) : undefined
    const publishTurn =
      env.GCP_PROJECT_ID && env.PUBSUB_TURNS_TOPIC
        ? (turnRequest: Parameters<typeof publishTurnRequest>[0]) =>
            publishTurnRequest(turnRequest, {
              gcpProjectId: env.GCP_PROJECT_ID,
              topic: env.PUBSUB_TURNS_TOPIC,
              logger: deps.logger,
              fetchFn: deps.fetchFn,
            })
        : undefined
    registerRecordingRoutes(app, {
      ...deps.roomRealtime,
      rateLimiter,
      localUploadsEnabled: !gcsUpload,
      ttsFileStore,
      gcsUpload,
      publishTurn,
    })
    registerRecordingLevelRoute(app, { ...deps.roomRealtime, rateLimiter })
    registerCommentRoutes(app, deps.roomRealtime)
    registerVoteRoutes(app, {
      ...deps.roomRealtime,
      rateLimiter,
      reactShedThreshold: deps.env.SSE_SHED_REACT_THRESHOLD,
    })
    registerResultsRoutes(app, {
      store: deps.roomRealtime.store,
      pool: deps.pool,
      roomTokenSecret: deps.roomRealtime.roomTokenSecret,
      getHostSession: deps.roomRealtime.getHostSession,
      gcpProjectId: env.GCP_PROJECT_ID,
      logger: deps.logger,
      fetchFn: deps.fetchFn,
    })
    registerRoomSseRoutes(app, {
      ...deps.roomRealtime,
      ...(storyMaps && { storyMaps }),
      logger: deps.logger,
      ipOptions,
      sseSlots,
      rateLimiter,
      maxConnectionsPerIp: deps.roomRealtime.maxConnectionsPerIp ?? env.MAX_SSE_PER_IP,
      maxConnectionsPerActor: deps.roomRealtime.maxConnectionsPerActor ?? env.MAX_SSE_PER_ACTOR,
      maxConnectionsPerInstance:
        deps.roomRealtime.maxConnectionsPerInstance ?? env.MAX_SSE_PER_INSTANCE,
      onResultsReached:
        deps.roomRealtime.onResultsReached ??
        (async (snapshot, hostUserId) => {
          await persistMatchResults({
            pool: deps.pool,
            snapshot,
            hostUserId,
            gcpProjectId: env.GCP_PROJECT_ID,
            logger: deps.logger,
            fetchFn: deps.fetchFn,
          })
        }),
    })
  }

  app.notFound((c) => c.json({ error: 'NOT_FOUND' }, 404))

  app.onError((err, c) => {
    if (err instanceof AppError) {
      if (err.headers) {
        for (const [k, v] of Object.entries(err.headers)) {
          c.header(k, v)
        }
      }
      return c.json({ error: err.code }, err.status)
    }
    deps.logger.error(
      { err, requestId: c.get('requestId'), path: c.req.path },
      'unhandled api error',
    )
    return c.json({ error: 'INTERNAL_ERROR' }, 500)
  })

  return app
}
