import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { buildReadinessReport, isAllowedMutationOrigin, type ProbeResult } from './domain/health.ts'
import type { ApiEnv } from './lib/env.ts'
import { AppError } from './lib/errors.ts'
import type { Logger } from './lib/logger.ts'

export type AppDeps = {
  env: ApiEnv
  logger: Logger
  checkPostgres: () => Promise<ProbeResult>
  checkRedis: () => Promise<ProbeResult>
  authHandler: (req: Request) => Promise<Response> | Response
}

export function createApp(deps: AppDeps) {
  const app = new Hono()
  const allowedOrigins = [...new Set([deps.env.APP_ORIGIN, deps.env.BETTER_AUTH_URL])]

  app.use('*', async (c, next) => {
    const start = performance.now()
    const requestId = c.req.header('x-request-id') ?? crypto.randomUUID()
    c.header('X-Request-Id', requestId)
    c.header('X-Content-Type-Options', 'nosniff')
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin')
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
    const origin = c.req.header('origin')
    if (!isAllowedMutationOrigin(c.req.method, origin, allowedOrigins)) {
      throw new AppError(403, 'CSRF_ORIGIN_MISMATCH')
    }
    await next()
  })

  app.get('/healthz', (c) => c.json({ ok: true, ts: new Date().toISOString() }))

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
      },
      modes: {
        llm: deps.env.LLM_MODE,
        voice: deps.env.VOICE_MODE,
      },
    }),
  )

  app.on(['GET', 'POST'], '/api/auth/*', (c) => deps.authHandler(c.req.raw))

  app.notFound((c) => c.json({ error: 'NOT_FOUND' }, 404))

  app.onError((err, c) => {
    if (err instanceof AppError) {
      return c.json({ error: err.code }, err.status)
    }
    deps.logger.error({ err, path: c.req.path }, 'unhandled api error')
    return c.json({ error: 'INTERNAL_ERROR' }, 500)
  })

  return app
}
