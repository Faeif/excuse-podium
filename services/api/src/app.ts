import type { SoloTurnResponse } from '@ep/contracts'
import { loadClipRules, loadDrawRules, loadPlans } from '@ep/scenarios'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import type { ChatPurse } from './adapters/chatPurse.ts'
import type { DailyCaps } from './adapters/dailyCaps.ts'
import type { UserDailyQuotaStore } from './adapters/dailyQuotas.ts'
import { createFileStore, type FileStore } from './adapters/fileStore.ts'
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
import { createOrderBook } from './domain/appOrders.ts'
import { forgetVoice } from './domain/clonedVoices.ts'
import { createDrawer } from './domain/drawer.ts'
import { createFilmer } from './domain/filmer.ts'
import { buildReadinessReport, type ProbeResult } from './domain/health.ts'
import { InMemoryLiveMeterLeaseStore, type LiveMeterLeaseStore } from './domain/liveTalk.ts'
import { clearClips } from './domain/ownClips.ts'
import { clearPictures } from './domain/ownPictures.ts'
import { planOf } from './domain/plan.ts'
import { withVoices } from './domain/roomStory.ts'
import { isAllowedMutationOrigin, sanitizeRequestId } from './domain/security.ts'
import { whyNotForPlayers } from './domain/storyCheck.ts'
import type { ApiEnv } from './lib/env.ts'
import { AppError } from './lib/errors.ts'
import type { Logger } from './lib/logger.ts'
import { type AccountRouteDeps, registerAccountRoutes } from './routes/account.ts'
import { registerAgeRoutes } from './routes/age.ts'
import { type BillingRouteDeps, registerBillingRoutes } from './routes/billing.ts'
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
import { registerCreatorRoutes } from './routes/creators.ts'
import { registerCustomCardRoutes } from './routes/customCards.ts'
import { registerDrawRoutes } from './routes/draw.ts'
import { findPublishedEpisode, registerEpisodeRoutes } from './routes/episodes.ts'
import { registerLibraryRoutes } from './routes/library.ts'
import { type LiveTalkRouteDeps, registerLiveTalkRoutes } from './routes/liveTalk.ts'
import { createTill } from './routes/paidOrder.ts'
import { registerPlanRoutes } from './routes/plan.ts'
import { registerPushRoutes } from './routes/push.ts'
import { registerRecordingRoutes } from './routes/recording.ts'
import { registerRecordingLevelRoute } from './routes/recordingLevel.ts'
import { persistMatchResults, registerResultsRoutes } from './routes/results.ts'
import { registerRoomDoorRoutes } from './routes/roomDoor.ts'
import { registerRoomRoutes } from './routes/rooms.ts'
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
  authHandler: (req: Request) => Promise<Response> | Response
  fetchFn?: typeof fetch
  chatPurse?: ChatPurse
  dailyCaps?: DailyCaps
  userQuotas?: UserDailyQuotaStore
  liveMeterLeases?: LiveMeterLeaseStore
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
}

type AppVariables = {
  requestId: string
}

export function createApp(deps: AppDeps) {
  const app = new Hono<{ Variables: AppVariables }>()
  const allowedOrigins = [...new Set([deps.env.APP_ORIGIN, deps.env.BETTER_AUTH_URL])]
  const isProd = deps.env.NODE_ENV === 'production'

  app.use('*', async (c, next) => {
    const start = performance.now()
    const requestId = sanitizeRequestId(c.req.header('x-request-id'))
    c.set('requestId', requestId)
    c.header('X-Request-Id', requestId)
    c.header('X-Content-Type-Options', 'nosniff')
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin')
    c.header('Content-Security-Policy', "frame-ancestors 'none'")
    if (isProd) {
      c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
    }
    await next()
    deps.logger.info({
      requestId,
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
      allowHeaders: ['Content-Type', 'Authorization', 'X-Idempotency-Key'],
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

  app.get('/healthz', (c) => c.json({ ok: true, ts: new Date().toISOString() }))
  app.get('/api/healthz', (c) => c.json({ ok: true, ts: new Date().toISOString() }))

  app.get('/readyz', async (c) => {
    const [postgres, redis] = await Promise.all([deps.checkPostgres(), deps.checkRedis()])
    const report = buildReadinessReport({
      postgres,
      redis,
      llmMode: deps.env.LLM_MODE,
      voiceMode: deps.env.VOICE_MODE,
      flags: deps.env.flags,
      googleAuthEnabled: deps.env.googleAuthEnabled,
    })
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

  app.on(['GET', 'POST'], '/api/auth/*', (c) => deps.authHandler(c.req.raw))

  const roomStore = deps.roomRealtime?.store
  const sharedIsPlayerRevoked =
    deps.liveTalk?.isPlayerRevoked ??
    (roomStore
      ? (code: string, playerId: string) => roomStore.isPlayerKicked(code, playerId)
      : undefined)

  registerVoiceRoutes(app, {
    env: deps.env,
    fetchFn: deps.fetchFn,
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
  registerPushRoutes(app, {
    store: pushStore,
    dispatcher: pushDispatcher,
    getAuthUserId: getUserId,
    dispatchSecret: deps.env.PUSH_DISPATCH_SECRET,
  })
  registerVoiceCloneRoutes(app, {
    env: deps.env,
    files,
    walletStore,
    getAuthUserId: getUserId,
    fetchFn: deps.fetchFn,
    push: pushDispatcher,
    ...deps.voiceClone,
  })
  const liveMeterLeases = deps.liveMeterLeases ?? new InMemoryLiveMeterLeaseStore()
  registerBillingRoutes(app, {
    env: deps.env,
    fetchFn: deps.fetchFn,
    liveMeterLeases,
    ...deps.billing,
  })
  registerCatalogRoutes(app)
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
      push: pushDispatcher,
    })
    registerCreatorRoutes(app, { pool, getUserId, walletStore: deps.billing?.walletStore })
  }
  registerLibraryRoutes(app, { pool: deps.pool, files, getAuthUserId: getUserId, limitsOf })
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
    registerDrawRoutes(app, { ...workshop, ...till, getAuthUserId: getUserId })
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
    push: pushDispatcher,
  })
  registerSoloWatchRoutes(app, {
    hub: deps.soloWatchHub ?? new SoloWatchHub({ logger: deps.logger }),
    secret: deps.env.ROOM_TOKEN_SECRET,
  })
  registerStoryChatRoutes(app, {
    env: deps.env,
    logger: deps.logger,
    fetchFn: deps.fetchFn,
    pool: deps.pool,
    purse: deps.chatPurse,
    walletStore: deps.billing?.walletStore,
    getAuthUserId: getUserId,
    workshop,
  })
  if (deps.connector && deps.pool && getUserId && deps.billing?.walletStore) {
    registerConnectorRoutes(app, {
      env: deps.env,
      auth: deps.connector.auth,
      pool: deps.pool,
      limitsOf,
      making: workshop && till && { workshop, orders: createOrderBook(createTill(till)) },
      getAuthUserId: getUserId,
      logger: deps.logger,
    })
  }
  registerEpisodeRoutes(app, {
    pool: deps.pool,
    getAuthUserId: deps.billing?.getAuthUserId,
    createEnabled: deps.env.flags.createMode === 'on',
  })
  registerAccountRoutes(app, {
    pool: deps.pool,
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
    getAuthUserId: deps.billing?.getAuthUserId,
    ...deps.account,
  })
  registerLiveTalkRoutes(app, {
    env: deps.env,
    walletStore: deps.billing?.walletStore,
    getAuthUserId: getUserId,
    liveMeterLeases,
    fetchFn: deps.fetchFn,
    ...deps.liveTalk,
    isPlayerRevoked: sharedIsPlayerRevoked,
  })
  if (deps.roomRealtime) {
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
      registerRoomDoorRoutes(app, { ...deps.roomRealtime, openRooms })
      registerStillHereRoute(app, { ...deps.roomRealtime, openRooms })
    }
    registerRoomRoutes(app, {
      ...deps.roomRealtime,
      walletStore,
      userQuotas: deps.userQuotas,
      ...(pool && {
        findEpisode: (slug: string) => findPublishedEpisode(pool, slug),
        findStory: (slug: string) => findPartyStory(pool, slug),
        storyMaps,
      }),
    })
    registerCardRoutes(app, deps.roomRealtime)
    registerCustomCardRoutes(app, deps.roomRealtime)
    const env = deps.env
    const gcsUpload =
      env.GCS_AUDIO_BUCKET && env.GCS_SIGNER_EMAIL && env.GCS_SIGNER_PRIVATE_KEY
        ? {
            bucket: env.GCS_AUDIO_BUCKET,
            signerEmail: env.GCS_SIGNER_EMAIL,
            privateKeyPem: env.GCS_SIGNER_PRIVATE_KEY,
            appOrigin: env.APP_ORIGIN,
            nodeEnv: env.NODE_ENV,
            fetchFn: deps.fetchFn ?? fetch,
          }
        : undefined
    registerRecordingRoutes(app, {
      ...deps.roomRealtime,
      localUploadsEnabled: !gcsUpload,
      gcsUpload,
    })
    registerRecordingLevelRoute(app, deps.roomRealtime)
    registerCommentRoutes(app, deps.roomRealtime)
    registerVoteRoutes(app, {
      ...deps.roomRealtime,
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
      maxConnectionsPerIp: deps.roomRealtime.maxConnectionsPerIp ?? env.MAX_SSE_PER_IP,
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
