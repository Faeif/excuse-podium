import {
  DEFAULT_PUSH_PREFERENCES,
  Locale,
  type Locale as LocaleType,
  PushPreferences,
  type PushPreferences as PushPreferencesType,
} from '@ep/contracts'
import type { Pool } from 'pg'
import { withUserScope } from './postgres.ts'

export const MAX_PUSH_DEVICES_PER_USER = 5
export const MAX_PUSH_FAIL_COUNT = 5

export type StoredPushSubscription = {
  id: string
  userId: string
  endpoint: string
  p256dh: string
  auth: string
  locale: LocaleType
  prefs: PushPreferencesType
  quietHoursEnabled: boolean
  userAgent: string | null
  failCount: number
  lastSeenAt: string
  createdAt: string
}

export type UpsertPushSubscriptionInput = {
  userId: string
  endpoint: string
  p256dh: string
  auth: string
  locale: LocaleType
  prefs?: Partial<PushPreferencesType>
  quietHoursEnabled?: boolean
  userAgent?: string | null
}

export type UpdatePushPrefsInput = {
  userId: string
  endpoint?: string
  locale?: LocaleType
  prefs?: Partial<PushPreferencesType>
  quietHoursEnabled?: boolean
}

export interface PushSubscriptionStore {
  ensureSchema(): Promise<void>
  listByUser(userId: string): Promise<StoredPushSubscription[]>
  upsert(input: UpsertPushSubscriptionInput): Promise<StoredPushSubscription>
  deleteByEndpoint(userId: string, endpoint: string): Promise<boolean>
  deleteByEndpointUnscoped(endpoint: string): Promise<void>
  updatePrefs(input: UpdatePushPrefsInput): Promise<StoredPushSubscription[]>
  recordDeliverySuccess(userId: string, endpoint: string): Promise<void>
  recordDeliveryFailure(userId: string, endpoint: string): Promise<{ pruned: boolean }>
}

type DbRow = {
  id: string
  user_id: string
  endpoint: string
  p256dh: string
  auth: string
  locale: string
  prefs: unknown
  quiet_hours_enabled: boolean
  user_agent: string | null
  fail_count: number
  last_seen_at: Date | string
  created_at: Date | string
}

function parsePrefs(raw: unknown): PushPreferencesType {
  const parsed = PushPreferences.safeParse(raw)
  return parsed.success ? parsed.data : { ...DEFAULT_PUSH_PREFERENCES }
}

function toStored(row: DbRow): StoredPushSubscription {
  return {
    id: row.id,
    userId: row.user_id,
    endpoint: row.endpoint,
    p256dh: row.p256dh,
    auth: row.auth,
    locale: Locale.catch('th').parse(row.locale),
    prefs: parsePrefs(row.prefs),
    quietHoursEnabled: Boolean(row.quiet_hours_enabled),
    userAgent: row.user_agent,
    failCount: Number(row.fail_count ?? 0),
    lastSeenAt:
      row.last_seen_at instanceof Date ? row.last_seen_at.toISOString() : String(row.last_seen_at),
    createdAt:
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  }
}

export class PostgresPushSubscriptionStore implements PushSubscriptionStore {
  private readonly pool: Pool
  private schemaReady: Promise<void> | null = null

  constructor(pool: Pool) {
    this.pool = pool
  }

  ensureSchema(): Promise<void> {
    if (process.env.NODE_ENV === 'production') {
      return Promise.resolve()
    }
    if (!this.schemaReady) {
      this.schemaReady = this.pool
        .query(`
          CREATE TABLE IF NOT EXISTS push_subscriptions (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            user_id text NOT NULL,
            endpoint text NOT NULL UNIQUE,
            p256dh text NOT NULL,
            auth text NOT NULL,
            locale text NOT NULL DEFAULT 'th' CHECK (char_length(locale) BETWEEN 2 AND 12),
            prefs jsonb NOT NULL DEFAULT '{"challenge_reply":true,"voice_ready":true,"story_review":true,"story_milestone":true,"inbox_message":true,"daily_reminder":false}'::jsonb,
            quiet_hours_enabled boolean NOT NULL DEFAULT true,
            user_agent text,
            fail_count integer NOT NULL DEFAULT 0 CHECK (fail_count >= 0),
            last_seen_at timestamptz NOT NULL DEFAULT now(),
            created_at timestamptz NOT NULL DEFAULT now()
          );
          CREATE INDEX IF NOT EXISTS push_subscriptions_user_recent
            ON push_subscriptions (user_id, created_at DESC);
        `)
        .then(() => undefined)
        .catch((err) => {
          this.schemaReady = null
          throw err
        })
    }
    return this.schemaReady
  }

  async listByUser(userId: string): Promise<StoredPushSubscription[]> {
    await this.ensureSchema()
    return withUserScope(this.pool, userId, async (client) => {
      const res = await client.query<DbRow>(
        `SELECT id, user_id, endpoint, p256dh, auth, locale, prefs, quiet_hours_enabled,
                user_agent, fail_count, last_seen_at, created_at
         FROM push_subscriptions
         WHERE user_id = $1
         ORDER BY created_at DESC`,
        [userId],
      )
      return res.rows.map(toStored)
    })
  }

  async upsert(input: UpsertPushSubscriptionInput): Promise<StoredPushSubscription> {
    await this.ensureSchema()
    return withUserScope(this.pool, input.userId, async (client) => {
      const existingList = await client.query<DbRow>(
        `SELECT id, user_id, endpoint, p256dh, auth, locale, prefs, quiet_hours_enabled,
                user_agent, fail_count, last_seen_at, created_at
         FROM push_subscriptions
         WHERE user_id = $1
         ORDER BY created_at DESC`,
        [input.userId],
      )
      const latestPrefs = existingList.rows[0]
        ? parsePrefs(existingList.rows[0].prefs)
        : { ...DEFAULT_PUSH_PREFERENCES }
      const mergedPrefs: PushPreferencesType = { ...latestPrefs, ...(input.prefs ?? {}) }
      const quietHours =
        input.quietHoursEnabled ?? existingList.rows[0]?.quiet_hours_enabled ?? true

      // Shared device transfer: remove stale row if this browser endpoint belonged to another user before.
      await client.query('DELETE FROM push_subscriptions WHERE endpoint = $1 AND user_id <> $2', [
        input.endpoint,
        input.userId,
      ])

      const res = await client.query<DbRow>(
        `INSERT INTO push_subscriptions (
           user_id, endpoint, p256dh, auth, locale, prefs, quiet_hours_enabled, user_agent, fail_count, last_seen_at
         ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, 0, now())
         ON CONFLICT (endpoint) DO UPDATE SET
           user_id = EXCLUDED.user_id,
           p256dh = EXCLUDED.p256dh,
           auth = EXCLUDED.auth,
           locale = EXCLUDED.locale,
           prefs = EXCLUDED.prefs,
           quiet_hours_enabled = EXCLUDED.quiet_hours_enabled,
           user_agent = EXCLUDED.user_agent,
           fail_count = 0,
           last_seen_at = now()
         RETURNING id, user_id, endpoint, p256dh, auth, locale, prefs, quiet_hours_enabled,
                   user_agent, fail_count, last_seen_at, created_at`,
        [
          input.userId,
          input.endpoint,
          input.p256dh,
          input.auth,
          input.locale,
          JSON.stringify(mergedPrefs),
          quietHours,
          input.userAgent?.slice(0, 240) ?? null,
        ],
      )

      // Cap active devices per user by evicting oldest excess subscriptions.
      await client.query(
        `DELETE FROM push_subscriptions
         WHERE user_id = $1
           AND id NOT IN (
             SELECT id FROM push_subscriptions
             WHERE user_id = $1
             ORDER BY last_seen_at DESC, created_at DESC
             LIMIT $2
           )`,
        [input.userId, MAX_PUSH_DEVICES_PER_USER],
      )

      const row = res.rows[0]
      if (!row) throw new Error('push subscription upsert returned no row')
      return toStored(row)
    })
  }

  async deleteByEndpoint(userId: string, endpoint: string): Promise<boolean> {
    await this.ensureSchema()
    return withUserScope(this.pool, userId, async (client) => {
      const res = await client.query(
        'DELETE FROM push_subscriptions WHERE user_id = $1 AND endpoint = $2',
        [userId, endpoint],
      )
      return (res.rowCount ?? 0) > 0
    })
  }

  async deleteByEndpointUnscoped(endpoint: string): Promise<void> {
    await this.ensureSchema()
    await this.pool.query('DELETE FROM push_subscriptions WHERE endpoint = $1', [endpoint])
  }

  async updatePrefs(input: UpdatePushPrefsInput): Promise<StoredPushSubscription[]> {
    await this.ensureSchema()
    return withUserScope(this.pool, input.userId, async (client) => {
      const current = await client.query<DbRow>(
        `SELECT id, user_id, endpoint, p256dh, auth, locale, prefs, quiet_hours_enabled,
                user_agent, fail_count, last_seen_at, created_at
         FROM push_subscriptions
         WHERE user_id = $1
         ORDER BY created_at DESC`,
        [input.userId],
      )
      if (current.rows.length === 0) return []
      const base = parsePrefs(current.rows[0]?.prefs)
      const nextPrefs = { ...base, ...(input.prefs ?? {}) }
      const nextLocale = input.locale ?? Locale.catch('th').parse(current.rows[0]?.locale)
      const nextQuiet = input.quietHoursEnabled ?? current.rows[0]?.quiet_hours_enabled ?? true

      const res = await client.query<DbRow>(
        `UPDATE push_subscriptions
         SET prefs = $2::jsonb,
             locale = $3,
             quiet_hours_enabled = $4,
             last_seen_at = now()
         WHERE user_id = $1
         RETURNING id, user_id, endpoint, p256dh, auth, locale, prefs, quiet_hours_enabled,
                   user_agent, fail_count, last_seen_at, created_at`,
        [input.userId, JSON.stringify(nextPrefs), nextLocale, nextQuiet],
      )
      return res.rows.map(toStored)
    })
  }

  async recordDeliverySuccess(userId: string, endpoint: string): Promise<void> {
    await this.ensureSchema()
    await withUserScope(this.pool, userId, async (client) => {
      await client.query(
        `UPDATE push_subscriptions
         SET fail_count = 0, last_seen_at = now()
         WHERE user_id = $1 AND endpoint = $2`,
        [userId, endpoint],
      )
    })
  }

  async recordDeliveryFailure(userId: string, endpoint: string): Promise<{ pruned: boolean }> {
    await this.ensureSchema()
    return withUserScope(this.pool, userId, async (client) => {
      const res = await client.query<{ fail_count: number }>(
        `UPDATE push_subscriptions
         SET fail_count = fail_count + 1
         WHERE user_id = $1 AND endpoint = $2
         RETURNING fail_count`,
        [userId, endpoint],
      )
      const count = res.rows[0]?.fail_count ?? 0
      if (count >= MAX_PUSH_FAIL_COUNT) {
        await client.query('DELETE FROM push_subscriptions WHERE user_id = $1 AND endpoint = $2', [
          userId,
          endpoint,
        ])
        return { pruned: true }
      }
      return { pruned: false }
    })
  }
}

export class InMemoryPushSubscriptionStore implements PushSubscriptionStore {
  private readonly rows = new Map<string, StoredPushSubscription>()
  private seq = 0

  async ensureSchema(): Promise<void> {}

  async listByUser(userId: string): Promise<StoredPushSubscription[]> {
    return [...this.rows.values()]
      .filter((r) => r.userId === userId)
      .sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt))
  }

  async upsert(input: UpsertPushSubscriptionInput): Promise<StoredPushSubscription> {
    const existing = await this.listByUser(input.userId)
    const latestPrefs = existing[0]?.prefs ?? { ...DEFAULT_PUSH_PREFERENCES }
    const now = new Date().toISOString()
    const prev = this.rows.get(input.endpoint)
    const row: StoredPushSubscription = {
      id: prev?.id ?? `sub-${++this.seq}`,
      userId: input.userId,
      endpoint: input.endpoint,
      p256dh: input.p256dh,
      auth: input.auth,
      locale: input.locale,
      prefs: { ...latestPrefs, ...(input.prefs ?? {}) },
      quietHoursEnabled: input.quietHoursEnabled ?? existing[0]?.quietHoursEnabled ?? true,
      userAgent: input.userAgent?.slice(0, 240) ?? null,
      failCount: 0,
      lastSeenAt: now,
      createdAt: prev?.createdAt ?? now,
    }
    this.rows.set(input.endpoint, row)

    const userRows = await this.listByUser(input.userId)
    for (const stale of userRows.slice(MAX_PUSH_DEVICES_PER_USER)) {
      this.rows.delete(stale.endpoint)
    }
    return row
  }

  async deleteByEndpoint(userId: string, endpoint: string): Promise<boolean> {
    const row = this.rows.get(endpoint)
    if (!row || row.userId !== userId) return false
    this.rows.delete(endpoint)
    return true
  }

  async deleteByEndpointUnscoped(endpoint: string): Promise<void> {
    this.rows.delete(endpoint)
  }

  async updatePrefs(input: UpdatePushPrefsInput): Promise<StoredPushSubscription[]> {
    const list = await this.listByUser(input.userId)
    if (list.length === 0) return []
    const base = list[0]?.prefs ?? { ...DEFAULT_PUSH_PREFERENCES }
    const nextPrefs = { ...base, ...(input.prefs ?? {}) }
    const nextLocale = input.locale ?? list[0]?.locale ?? 'th'
    const nextQuiet = input.quietHoursEnabled ?? list[0]?.quietHoursEnabled ?? true
    const now = new Date().toISOString()

    return list.map((item) => {
      const updated: StoredPushSubscription = {
        ...item,
        prefs: nextPrefs,
        locale: nextLocale,
        quietHoursEnabled: nextQuiet,
        lastSeenAt: now,
      }
      this.rows.set(item.endpoint, updated)
      return updated
    })
  }

  async recordDeliverySuccess(userId: string, endpoint: string): Promise<void> {
    const row = this.rows.get(endpoint)
    if (row && row.userId === userId) {
      this.rows.set(endpoint, { ...row, failCount: 0, lastSeenAt: new Date().toISOString() })
    }
  }

  async recordDeliveryFailure(userId: string, endpoint: string): Promise<{ pruned: boolean }> {
    const row = this.rows.get(endpoint)
    if (!row || row.userId !== userId) return { pruned: false }
    const nextFail = row.failCount + 1
    if (nextFail >= MAX_PUSH_FAIL_COUNT) {
      this.rows.delete(endpoint)
      return { pruned: true }
    }
    this.rows.set(endpoint, { ...row, failCount: nextFail })
    return { pruned: false }
  }
}
