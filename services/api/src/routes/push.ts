import { timingSafeEqual } from 'node:crypto'
import {
  DEFAULT_PUSH_PREFERENCES,
  PushDispatchJob,
  PushPrefsUpdateRequest,
  PushStatusResponse,
  PushSubscribeRequest,
  PushUnsubscribeRequest,
  PushVapidKeyResponse,
} from '@ep/contracts'
import type { Hono } from 'hono'
import { z } from 'zod'
import {
  enforceLimit,
  InMemoryRateLimiterStore,
  type RateLimiterStore,
} from '../adapters/distributedLimits.ts'
import type { PushSubscriptionStore } from '../adapters/pushSubscriptions.ts'
import type { WebPushDispatcher } from '../adapters/webPush.ts'
import { validatePushSubscriptionInput } from '../domain/pushEndpoint.ts'
import { AppError } from '../lib/errors.ts'

const PUSH_MUTATION_LIMIT = 20
const PUSH_MUTATION_WINDOW_MS = 60_000

const PubSubPushEnvelope = z.object({
  message: z.object({
    data: z.string().min(1),
  }),
})

export type PushRouteDeps = {
  store: PushSubscriptionStore
  dispatcher: WebPushDispatcher
  getAuthUserId?: (req: Request) => Promise<string | null>
  dispatchSecret?: string
  expectedOidcEmail?: string
  fetchFn?: typeof fetch
  rateLimiter?: RateLimiterStore | undefined
}

async function verifyGoogleOidcPushBearer(
  authHeader: string | undefined,
  expectedEmail: string,
  fetchFn: typeof fetch,
): Promise<boolean> {
  if (!authHeader?.startsWith('Bearer ')) return false
  const idToken = authHeader.slice('Bearer '.length).trim()
  if (!idToken || idToken.length > 4096) return false
  try {
    const res = await fetchFn(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
      { signal: AbortSignal.timeout(3_000) },
    )
    if (!res.ok) return false
    const claims = (await res.json()) as {
      email?: unknown
      email_verified?: unknown
    }
    return (
      typeof claims.email === 'string' &&
      claims.email.toLowerCase() === expectedEmail.toLowerCase() &&
      (claims.email_verified === true || claims.email_verified === 'true')
    )
  } catch {
    return false
  }
}

function secretsEqual(expected: string, provided: string): boolean {
  const a = Buffer.from(expected, 'utf8')
  const b = Buffer.from(provided, 'utf8')
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

export function registerPushRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  deps: PushRouteDeps,
): void {
  const rateLimiter = deps.rateLimiter ?? new InMemoryRateLimiterStore()

  app.get('/api/push/vapid-key', (c) => {
    c.header('Cache-Control', 'public, max-age=300')
    return c.json(
      PushVapidKeyResponse.parse({
        enabled: deps.dispatcher.enabled,
        publicKey: deps.dispatcher.publicKey,
      }),
    )
  })

  app.get('/api/push/status', async (c) => {
    const userId = await deps.getAuthUserId?.(c.req.raw)
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')

    const subs = await deps.store.listByUser(userId)
    const latest = subs[0]
    return c.json(
      PushStatusResponse.parse({
        enabled: deps.dispatcher.enabled,
        subscribed: subs.length > 0,
        deviceCount: subs.length,
        locale: latest?.locale ?? 'th',
        prefs: latest?.prefs ?? DEFAULT_PUSH_PREFERENCES,
        quietHoursEnabled: latest?.quietHoursEnabled ?? true,
      }),
    )
  })

  app.post('/api/push/subscribe', async (c) => {
    const userId = await deps.getAuthUserId?.(c.req.raw)
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')
    await enforceLimit(
      rateLimiter,
      'push:mut',
      userId,
      PUSH_MUTATION_LIMIT,
      PUSH_MUTATION_WINDOW_MS,
    )
    if (!deps.dispatcher.enabled) throw new AppError(503, 'INTERNAL_ERROR')

    const parsed = PushSubscribeRequest.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')

    const validated = validatePushSubscriptionInput({
      endpoint: parsed.data.endpoint,
      p256dh: parsed.data.keys.p256dh,
      auth: parsed.data.keys.auth,
    })
    if (!validated.ok) throw new AppError(400, 'BAD_REQUEST')

    const saved = await deps.store.upsert({
      userId,
      endpoint: validated.value.endpoint,
      p256dh: parsed.data.keys.p256dh,
      auth: parsed.data.keys.auth,
      locale: parsed.data.locale,
      prefs: parsed.data.prefs,
      quietHoursEnabled: parsed.data.quietHoursEnabled,
      userAgent: c.req.header('user-agent') ?? null,
    })

    const all = await deps.store.listByUser(userId)
    return c.json(
      PushStatusResponse.parse({
        enabled: true,
        subscribed: true,
        deviceCount: all.length,
        locale: saved.locale,
        prefs: saved.prefs,
        quietHoursEnabled: saved.quietHoursEnabled,
      }),
      201,
    )
  })

  app.delete('/api/push/subscribe', async (c) => {
    const userId = await deps.getAuthUserId?.(c.req.raw)
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')
    await enforceLimit(
      rateLimiter,
      'push:mut',
      userId,
      PUSH_MUTATION_LIMIT,
      PUSH_MUTATION_WINDOW_MS,
    )

    const parsed = PushUnsubscribeRequest.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')

    await deps.store.deleteByEndpoint(userId, parsed.data.endpoint)
    const remaining = await deps.store.listByUser(userId)
    const latest = remaining[0]
    return c.json(
      PushStatusResponse.parse({
        enabled: deps.dispatcher.enabled,
        subscribed: remaining.length > 0,
        deviceCount: remaining.length,
        locale: latest?.locale ?? 'th',
        prefs: latest?.prefs ?? DEFAULT_PUSH_PREFERENCES,
        quietHoursEnabled: latest?.quietHoursEnabled ?? true,
      }),
    )
  })

  app.put('/api/push/prefs', async (c) => {
    const userId = await deps.getAuthUserId?.(c.req.raw)
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')
    await enforceLimit(
      rateLimiter,
      'push:mut',
      userId,
      PUSH_MUTATION_LIMIT,
      PUSH_MUTATION_WINDOW_MS,
    )

    const parsed = PushPrefsUpdateRequest.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')

    const updated = await deps.store.updatePrefs({
      userId,
      endpoint: parsed.data.endpoint,
      locale: parsed.data.locale,
      prefs: parsed.data.prefs,
      quietHoursEnabled: parsed.data.quietHoursEnabled,
    })
    const latest = updated[0]
    return c.json(
      PushStatusResponse.parse({
        enabled: deps.dispatcher.enabled,
        subscribed: updated.length > 0,
        deviceCount: updated.length,
        locale: latest?.locale ?? 'th',
        prefs: latest?.prefs ?? DEFAULT_PUSH_PREFERENCES,
        quietHoursEnabled: latest?.quietHoursEnabled ?? true,
      }),
    )
  })

  // Internal Pub/Sub push receiver: validates either Google OIDC Bearer JWT (native GCP Pub/Sub Push)
  // or shared x-ep-push-secret via constant-time compare.
  app.post('/api/internal/push/dispatch', async (c) => {
    if (!deps.dispatchSecret && !deps.expectedOidcEmail) throw new AppError(404, 'NOT_FOUND')
    const providedSecret = c.req.header('x-ep-push-secret') ?? ''
    const secretOk = Boolean(
      deps.dispatchSecret && providedSecret && secretsEqual(deps.dispatchSecret, providedSecret),
    )
    const oidcOk =
      !secretOk && deps.expectedOidcEmail
        ? await verifyGoogleOidcPushBearer(
            c.req.header('authorization'),
            deps.expectedOidcEmail,
            deps.fetchFn ?? fetch,
          )
        : false
    if (!secretOk && !oidcOk) {
      throw new AppError(401, 'UNAUTHORIZED')
    }

    const envelope = PubSubPushEnvelope.safeParse(await c.req.json().catch(() => null))
    if (!envelope.success) throw new AppError(400, 'BAD_REQUEST')

    let decoded: unknown
    try {
      decoded = JSON.parse(Buffer.from(envelope.data.message.data, 'base64').toString('utf8'))
    } catch {
      throw new AppError(400, 'BAD_REQUEST')
    }

    const job = PushDispatchJob.safeParse(decoded)
    if (!job.success) throw new AppError(400, 'BAD_REQUEST')

    const summary = await deps.dispatcher.dispatch(job.data)
    return c.json({ ok: true, summary })
  })
}
