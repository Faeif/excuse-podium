import {
  type PushDispatchJob,
  PushDispatchJob as PushDispatchJobSchema,
  PushNotificationPayload,
} from '@ep/contracts'
import type { Redis } from 'ioredis'
import { renderPushNotification } from '../domain/pushCopy.ts'
import {
  isQuietHoursBangkok,
  sanitizePushTargetUrl,
  validatePushSubscriptionInput,
} from '../domain/pushEndpoint.ts'
import {
  buildVapidAuthHeader,
  encryptPushPayload,
  type VapidConfig,
} from '../domain/webPushCrypto.ts'
import type { Logger } from '../lib/logger.ts'
import { fetchMetadataAccessToken } from './pubsubPublish.ts'
import type { PushSubscriptionStore, StoredPushSubscription } from './pushSubscriptions.ts'

const MAX_NON_URGENT_PUSH_PER_DAY = 3
const ACTIVE_PLAY_TTL_SECONDS = 600
const DEDUPE_TTL_SECONDS = 300
const PUSH_TIMEOUT_MS = 5_000
const MAX_CONCURRENCY = 4

export type PushDeliverySummary = {
  attempted: number
  delivered: number
  pruned: number
  skippedReason?:
    | 'disabled'
    | 'deduped'
    | 'active_play'
    | 'daily_cap'
    | 'no_subscriptions'
    | 'filtered_by_prefs_or_quiet_hours'
}

export type PushGuardStore = {
  claimDedupe(key: string, ttlSeconds: number): Promise<boolean>
  isActivePlay(userId: string): Promise<boolean>
  markActivePlay(userId: string, ttlSeconds: number): Promise<void>
  consumeDailyCap(userId: string, dayKey: string, limit: number): Promise<boolean>
}

export function createRedisPushGuardStore(redis: Redis): PushGuardStore {
  return {
    async claimDedupe(key, ttlSeconds) {
      const ok = await redis.set(`ep:push:dedupe:${key}`, '1', 'EX', ttlSeconds, 'NX')
      return ok === 'OK'
    },
    async isActivePlay(userId) {
      const exists = await redis.exists(`ep:push:active:${userId}`)
      return exists === 1
    },
    async markActivePlay(userId, ttlSeconds) {
      await redis.set(`ep:push:active:${userId}`, '1', 'EX', ttlSeconds)
    },
    async consumeDailyCap(userId, dayKey, limit) {
      const key = `ep:push:cap:${userId}:${dayKey}`
      const count = await redis.incr(key)
      if (count === 1) {
        await redis.expire(key, 26 * 3600)
      }
      return count <= limit
    },
  }
}

export function createInMemoryPushGuardStore(): PushGuardStore {
  const dedupe = new Map<string, number>()
  const active = new Map<string, number>()
  const caps = new Map<string, number>()
  return {
    async claimDedupe(key, ttlSeconds) {
      const now = Date.now()
      const exp = dedupe.get(key)
      if (exp && exp > now) return false
      dedupe.set(key, now + ttlSeconds * 1000)
      return true
    },
    async isActivePlay(userId) {
      const exp = active.get(userId)
      return Boolean(exp && exp > Date.now())
    },
    async markActivePlay(userId, ttlSeconds) {
      active.set(userId, Date.now() + ttlSeconds * 1000)
    },
    async consumeDailyCap(userId, dayKey, limit) {
      const key = `${userId}:${dayKey}`
      const next = (caps.get(key) ?? 0) + 1
      caps.set(key, next)
      return next <= limit
    },
  }
}

export type WebPushDispatcherDeps = {
  store: PushSubscriptionStore
  vapid?: VapidConfig
  guards?: PushGuardStore
  fetchFn?: typeof fetch
  logger?: Pick<Logger, 'info' | 'warn'>
  gcpProjectId?: string
  pubsubTopic?: string
  usePubSub?: boolean
  getAccessToken?: () => Promise<string>
  now?: () => Date
}

function bangkokDayKey(now: Date): string {
  const shifted = new Date(now.getTime() + 7 * 3600 * 1000)
  return shifted.toISOString().slice(0, 10)
}

export class WebPushDispatcher {
  private readonly store: PushSubscriptionStore
  private readonly vapid?: VapidConfig
  private readonly guards: PushGuardStore
  private readonly fetchFn: typeof fetch
  private readonly logger?: Pick<Logger, 'info' | 'warn'>
  private readonly gcpProjectId?: string
  private readonly pubsubTopic: string
  private readonly usePubSub: boolean
  private readonly getAccessToken?: () => Promise<string>
  private readonly now: () => Date

  constructor(deps: WebPushDispatcherDeps) {
    this.store = deps.store
    this.vapid = deps.vapid
    this.guards = deps.guards ?? createInMemoryPushGuardStore()
    this.fetchFn = deps.fetchFn ?? fetch
    this.logger = deps.logger
    this.gcpProjectId = deps.gcpProjectId
    this.pubsubTopic = deps.pubsubTopic?.trim() || 'push-notifications'
    this.usePubSub = Boolean(deps.usePubSub && deps.gcpProjectId)
    this.getAccessToken = deps.getAccessToken
    this.now = deps.now ?? (() => new Date())
  }

  get enabled(): boolean {
    return Boolean(this.vapid)
  }

  get publicKey(): string | null {
    return this.vapid?.publicKey ?? null
  }

  async markUserActivePlay(userId: string): Promise<void> {
    await this.guards.markActivePlay(userId, ACTIVE_PLAY_TTL_SECONDS).catch(() => {})
  }

  /**
   * Publishes to Cloud Pub/Sub when configured (immune to Cloud Run post-response CPU throttling),
   * or executes bounded direct dispatch in local dev / tests.
   */
  enqueue(rawJob: PushDispatchJob): void {
    if (!this.vapid) return
    const parsed = PushDispatchJobSchema.safeParse(rawJob)
    if (!parsed.success) return
    const job = parsed.data

    if (this.usePubSub && this.gcpProjectId) {
      void this.publishToPubSub(job).catch((err) => {
        this.logger?.warn({ err, userId: job.userId, category: job.category }, 'push_pubsub_failed')
      })
      return
    }

    void this.dispatch(job).catch((err) => {
      this.logger?.warn({ err, userId: job.userId, category: job.category }, 'push_dispatch_failed')
    })
  }

  /**
   * Fan-out batching helper for mass announcements: chunks jobs into bounded batches (default 100)
   * so Cloud Pub/Sub or direct dispatch never bursts tens of thousands of concurrent HTTP calls.
   */
  async enqueueBatch(rawJobs: readonly PushDispatchJob[], chunkSize = 100): Promise<number> {
    if (!this.vapid || rawJobs.length === 0) return 0
    const safeChunk = Math.max(1, Math.min(500, Math.floor(chunkSize)))
    let accepted = 0
    for (let i = 0; i < rawJobs.length; i += safeChunk) {
      const slice = rawJobs.slice(i, i + safeChunk)
      const valid: PushDispatchJob[] = []
      for (const raw of slice) {
        const parsed = PushDispatchJobSchema.safeParse(raw)
        if (parsed.success) valid.push(parsed.data)
      }
      if (valid.length === 0) continue
      if (this.usePubSub && this.gcpProjectId) {
        const token = this.getAccessToken
          ? await this.getAccessToken()
          : await fetchMetadataAccessToken(this.fetchFn)
        const endpoint = `https://pubsub.googleapis.com/v1/projects/${encodeURIComponent(this.gcpProjectId)}/topics/${encodeURIComponent(this.pubsubTopic)}:publish`
        const messages = valid.map((job) => ({
          data: Buffer.from(JSON.stringify(job), 'utf8').toString('base64'),
          attributes: { category: job.category },
        }))
        const res = await this.fetchFn(endpoint, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ messages }),
          signal: AbortSignal.timeout(5_000),
        })
        if (res.ok) accepted += valid.length
      } else {
        for (const job of valid) {
          this.enqueue(job)
          accepted += 1
        }
      }
    }
    return accepted
  }

  async publishToPubSub(job: PushDispatchJob): Promise<boolean> {
    if (!this.gcpProjectId) return false
    const token = this.getAccessToken
      ? await this.getAccessToken()
      : await fetchMetadataAccessToken(this.fetchFn)
    const endpoint = `https://pubsub.googleapis.com/v1/projects/${encodeURIComponent(this.gcpProjectId)}/topics/${encodeURIComponent(this.pubsubTopic)}:publish`
    const data = Buffer.from(JSON.stringify(job), 'utf8').toString('base64')
    const res = await this.fetchFn(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [{ data, attributes: { category: job.category } }],
      }),
      signal: AbortSignal.timeout(4_000),
    })
    if (!res.ok) {
      await res.text().catch(() => '')
      this.logger?.warn(
        { status: res.status, topic: this.pubsubTopic, category: job.category },
        'push_pubsub_publish_error',
      )
      return false
    }
    return true
  }

  async dispatch(rawJob: PushDispatchJob): Promise<PushDeliverySummary> {
    if (!this.vapid) {
      return { attempted: 0, delivered: 0, pruned: 0, skippedReason: 'disabled' }
    }
    const job = PushDispatchJobSchema.parse(rawJob)
    const current = this.now()

    if (job.dedupeKey) {
      const claimed = await this.guards
        .claimDedupe(`${job.userId}:${job.dedupeKey}`, DEDUPE_TTL_SECONDS)
        .catch(() => true)
      if (!claimed) {
        return { attempted: 0, delivered: 0, pruned: 0, skippedReason: 'deduped' }
      }
    }

    // Never interrupt active solo/party gameplay with non-urgent pushes.
    if (!job.urgent) {
      const active = await this.guards.isActivePlay(job.userId).catch(() => false)
      if (active) {
        return { attempted: 0, delivered: 0, pruned: 0, skippedReason: 'active_play' }
      }
    }

    const subs = await this.store.listByUser(job.userId)
    if (subs.length === 0) {
      return { attempted: 0, delivered: 0, pruned: 0, skippedReason: 'no_subscriptions' }
    }

    const inQuietHours = isQuietHoursBangkok(current)
    const eligible = subs.filter((sub) => {
      if (!sub.prefs[job.category]) return false
      if (!job.urgent && sub.quietHoursEnabled && inQuietHours) return false
      return true
    })

    if (eligible.length === 0) {
      return {
        attempted: 0,
        delivered: 0,
        pruned: 0,
        skippedReason: 'filtered_by_prefs_or_quiet_hours',
      }
    }

    if (!job.urgent) {
      const allowed = await this.guards
        .consumeDailyCap(job.userId, bangkokDayKey(current), MAX_NON_URGENT_PUSH_PER_DAY)
        .catch(() => true)
      if (!allowed) {
        return { attempted: 0, delivered: 0, pruned: 0, skippedReason: 'daily_cap' }
      }
    }

    let delivered = 0
    let pruned = 0
    let attempted = 0

    for (let i = 0; i < eligible.length; i += MAX_CONCURRENCY) {
      const batch = eligible.slice(i, i + MAX_CONCURRENCY)
      const results = await Promise.all(batch.map((sub) => this.sendToDevice(sub, job, current)))
      for (const r of results) {
        attempted += r.attempted ? 1 : 0
        delivered += r.delivered ? 1 : 0
        pruned += r.pruned ? 1 : 0
      }
    }

    return { attempted, delivered, pruned }
  }

  private async sendToDevice(
    sub: StoredPushSubscription,
    job: PushDispatchJob,
    now: Date,
  ): Promise<{ attempted: boolean; delivered: boolean; pruned: boolean }> {
    if (!this.vapid) return { attempted: false, delivered: false, pruned: false }

    const validated = validatePushSubscriptionInput({
      endpoint: sub.endpoint,
      p256dh: sub.p256dh,
      auth: sub.auth,
    })
    if (!validated.ok) {
      await this.store.deleteByEndpoint(sub.userId, sub.endpoint).catch(() => {})
      return { attempted: false, delivered: false, pruned: true }
    }

    const localized = renderPushNotification(sub.locale, job.event)
    const payload = PushNotificationPayload.parse({
      title: localized.title,
      body: localized.body,
      url: sanitizePushTargetUrl(job.url),
      tag: job.tag,
      category: job.category,
      renotify: job.urgent,
    })

    const plaintext = Buffer.from(JSON.stringify(payload), 'utf8')
    const encrypted = encryptPushPayload(
      plaintext,
      validated.value.p256dhBytes,
      validated.value.authBytes,
    )
    const authHeader = buildVapidAuthHeader(
      validated.value.origin,
      this.vapid,
      Math.floor(now.getTime() / 1000),
    )

    const headers: Record<string, string> = {
      Authorization: authHeader,
      'Content-Type': 'application/octet-stream',
      'Content-Encoding': 'aes128gcm',
      TTL: String(job.ttlSeconds),
      Urgency: job.urgent ? 'high' : 'normal',
    }
    if (job.topic) {
      headers.Topic = job.topic
    }

    try {
      const res = await this.fetchFn(validated.value.endpoint, {
        method: 'POST',
        headers,
        body: new Uint8Array(encrypted.ciphertext),
        signal: AbortSignal.timeout(PUSH_TIMEOUT_MS),
      })

      if (res.status >= 200 && res.status < 300) {
        await this.store.recordDeliverySuccess(sub.userId, sub.endpoint).catch(() => {})
        return { attempted: true, delivered: true, pruned: false }
      }

      if (res.status === 404 || res.status === 410) {
        await this.store.deleteByEndpoint(sub.userId, sub.endpoint).catch(() => {})
        return { attempted: true, delivered: false, pruned: true }
      }

      const outcome = await this.store
        .recordDeliveryFailure(sub.userId, sub.endpoint)
        .catch(() => ({
          pruned: false,
        }))
      this.logger?.warn(
        { status: res.status, category: job.category, pruned: outcome.pruned },
        'web_push_delivery_rejected',
      )
      return { attempted: true, delivered: false, pruned: outcome.pruned }
    } catch (err) {
      const outcome = await this.store
        .recordDeliveryFailure(sub.userId, sub.endpoint)
        .catch(() => ({
          pruned: false,
        }))
      this.logger?.warn(
        { err, category: job.category, pruned: outcome.pruned },
        'web_push_delivery_error',
      )
      return { attempted: true, delivered: false, pruned: outcome.pruned }
    }
  }
}
