import {
  ConsentSubmitRequest,
  ContentReportRequest,
  LEGAL_CONFIG,
  minAgeForRegion,
  OnboardingCountryRequest,
  OnboardingPersonaRequest,
  OnboardingPreferencesRequest,
  type OnboardingStateResponse,
  type PronounOption,
  type SourceChannel,
  SourceSurveyRequest,
} from '@ep/contracts'
import type { Hono } from 'hono'
import type { Pool } from 'pg'
import { withUserScope } from '../adapters/postgres.ts'
import type { WalletStore } from '../domain/billing.ts'
import { type ClientIpOptions, extractClientRegion } from '../domain/clientIp.ts'
import { AppError } from '../lib/errors.ts'

export interface OnboardingRouteDeps {
  pool?: Pool | undefined
  walletStore?: WalletStore | undefined
  ipOptions?: ClientIpOptions | undefined
  getUserId?: ((req: Request) => Promise<string | null>) | undefined
}

function calcAgeYears(bornIso: string): number {
  const [y, m, d] = bornIso.split('-').map(Number)
  if (!y || !m || !d) return -1
  const now = new Date()
  let age = now.getUTCFullYear() - y
  const mm = now.getUTCMonth() + 1
  if (mm < m || (mm === m && now.getUTCDate() < d)) age -= 1
  return age
}

interface StateRow {
  step: number
  country: string | null
  doc_version: string | null
  marketing_opt_in: boolean
  analytics_opt_in: boolean
  visual_styles: string[]
  preferred_genres: string[]
  character_types: string[]
  nickname: string | null
  pronoun: PronounOption
  source_channel: SourceChannel | null
  source_reward_claimed_at: Date | null
  pledge_accepted_at: Date | null
  welcome_seen_at: Date | null
  completed_at: Date | null
}

export function registerOnboardingRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  deps: OnboardingRouteDeps,
): void {
  const requireUser = async (req: Request): Promise<string> => {
    const userId = (await deps.getUserId?.(req)) ?? null
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')
    return userId
  }

  const regionOf = (req: Request): string | null =>
    deps.ipOptions ? extractClientRegion(req, deps.ipOptions) : req.headers.get('cf-ipcountry')

  app.get('/api/onboarding/state', async (c) => {
    const userId = await requireUser(c.req.raw)
    const fallbackRegion = regionOf(c.req.raw)
    const fallbackMinAge = minAgeForRegion(fallbackRegion)
    const walletSnapshot = deps.walletStore?.getOrInitWallet
      ? await deps.walletStore.getOrInitWallet(userId).catch(() => null)
      : null
    const walletBalance = walletSnapshot?.totalBalance
    if (!deps.pool) {
      const empty: OnboardingStateResponse = {
        needsConsent: true,
        docVersion: LEGAL_CONFIG.docVersion,
        marketingOptIn: false,
        analyticsOptIn: false,
        minAge: fallbackMinAge,
        step: 1,
        country: null,
        visualStyles: [],
        preferredGenres: [],
        characterTypes: [],
        nickname: null,
        pronoun: 'you',
        hasBirthdate: false,
        pledgeAccepted: false,
        welcomeSeen: false,
        sourceChannel: null,
        sourceRewardClaimed: false,
        completed: false,
        ...(walletBalance !== undefined && { walletBalance }),
      }
      return c.json(empty)
    }
    const pool = deps.pool
    const resp = await withUserScope(pool, userId, async (db) => {
      const { rows } = await db.query<StateRow>(
        'SELECT * FROM user_onboarding_state WHERE user_id = $1 LIMIT 1',
        [userId],
      )
      const { rows: bRows } = await db.query<{ exists: boolean }>(
        'SELECT EXISTS(SELECT 1 FROM birthdays WHERE user_id = $1) AS exists',
        [userId],
      )
      const row = rows[0]
      const hasBirthdate = Boolean(bRows[0]?.exists)
      const effectiveMinAge = minAgeForRegion(row?.country ?? fallbackRegion)
      return {
        needsConsent: !row || row.doc_version !== LEGAL_CONFIG.docVersion,
        docVersion: row?.doc_version ?? LEGAL_CONFIG.docVersion,
        marketingOptIn: Boolean(row?.marketing_opt_in),
        analyticsOptIn: Boolean(row?.analytics_opt_in),
        minAge: effectiveMinAge,
        step: row?.step ?? 1,
        country: row?.country ?? null,
        visualStyles: row?.visual_styles ?? [],
        preferredGenres: row?.preferred_genres ?? [],
        characterTypes: row?.character_types ?? [],
        nickname: row?.nickname ?? null,
        pronoun: row?.pronoun ?? 'you',
        hasBirthdate,
        pledgeAccepted: Boolean(row?.pledge_accepted_at),
        welcomeSeen: Boolean(row?.welcome_seen_at),
        sourceChannel: row?.source_channel ?? null,
        sourceRewardClaimed: Boolean(row?.source_reward_claimed_at),
        completed: Boolean(row?.completed_at),
        ...(walletBalance !== undefined && { walletBalance }),
      } satisfies OnboardingStateResponse
    })
    return c.json(resp)
  })

  app.post('/api/onboarding/consent', async (c) => {
    const userId = await requireUser(c.req.raw)
    const parsed = ConsentSubmitRequest.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    if (!deps.pool) return c.json({ ok: true, docVersion: LEGAL_CONFIG.docVersion })
    const data = parsed.data
    await withUserScope(deps.pool, userId, async (db) => {
      const entries: Array<[string, 'grant' | 'withdraw']> = [
        ['terms', 'grant'],
        ['privacy', 'grant'],
        ['age_gate', 'grant'],
        ['marketing', data.marketingOptIn ? 'grant' : 'withdraw'],
        ['analytics', data.analyticsOptIn ? 'grant' : 'withdraw'],
      ]
      for (const [docKind, action] of entries) {
        await db.query(
          `INSERT INTO consent_events (user_id, doc_kind, doc_version, action, source, locale)
           VALUES ($1,$2,$3,$4,'onboarding',$5)`,
          [userId, docKind, LEGAL_CONFIG.docVersion, action, data.locale],
        )
      }
      await db.query(
        `INSERT INTO user_onboarding_state (
           user_id, step, doc_version, marketing_opt_in, analytics_opt_in, attribution_first_touch, updated_at
         ) VALUES ($1, 2, $2, $3, $4, $5::jsonb, now())
         ON CONFLICT (user_id) DO UPDATE SET
           doc_version = EXCLUDED.doc_version,
           marketing_opt_in = EXCLUDED.marketing_opt_in,
           analytics_opt_in = EXCLUDED.analytics_opt_in,
           step = GREATEST(user_onboarding_state.step, 2),
           attribution_first_touch = COALESCE(user_onboarding_state.attribution_first_touch, EXCLUDED.attribution_first_touch),
           updated_at = now()`,
        [
          userId,
          LEGAL_CONFIG.docVersion,
          data.marketingOptIn,
          data.analyticsOptIn,
          data.attribution ? JSON.stringify(data.attribution) : null,
        ],
      )
    })
    return c.json({ ok: true, docVersion: LEGAL_CONFIG.docVersion })
  })

  app.post('/api/onboarding/country', async (c) => {
    const userId = await requireUser(c.req.raw)
    const parsed = OnboardingCountryRequest.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    if (!deps.pool) return c.json({ ok: true, minAge: minAgeForRegion(parsed.data.country) })
    await withUserScope(deps.pool, userId, async (db) => {
      await db.query(
        `INSERT INTO user_onboarding_state (user_id, step, country, updated_at)
         VALUES ($1, 2, $2, now())
         ON CONFLICT (user_id) DO UPDATE SET
           country = EXCLUDED.country,
           step = GREATEST(user_onboarding_state.step, 2),
           updated_at = now()`,
        [userId, parsed.data.country],
      )
    })
    return c.json({ ok: true, minAge: minAgeForRegion(parsed.data.country) })
  })

  app.post('/api/onboarding/preferences', async (c) => {
    const userId = await requireUser(c.req.raw)
    const parsed = OnboardingPreferencesRequest.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    if (!deps.pool) return c.json({ ok: true })
    await withUserScope(deps.pool, userId, async (db) => {
      await db.query(
        `INSERT INTO user_onboarding_state (user_id, step, visual_styles, preferred_genres, character_types, updated_at)
         VALUES ($1, 3, $2, $3, $4, now())
         ON CONFLICT (user_id) DO UPDATE SET
           visual_styles = EXCLUDED.visual_styles,
           preferred_genres = EXCLUDED.preferred_genres,
           character_types = EXCLUDED.character_types,
           step = GREATEST(user_onboarding_state.step, 3),
           updated_at = now()`,
        [userId, parsed.data.visualStyles, parsed.data.preferredGenres, parsed.data.characterTypes],
      )
    })
    return c.json({ ok: true })
  })

  app.post('/api/onboarding/persona', async (c) => {
    const userId = await requireUser(c.req.raw)
    const parsed = OnboardingPersonaRequest.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    const age = calcAgeYears(parsed.data.born)
    if (age < 0 || age > 120) throw new AppError(400, 'BAD_REQUEST')
    if (!deps.pool) {
      const minAge = minAgeForRegion(regionOf(c.req.raw))
      if (age < minAge) return c.json({ error: 'AGE_TOO_YOUNG', minAge }, 403)
      return c.json({ ok: true, isAdult: age >= 18 })
    }
    const result = await withUserScope(deps.pool, userId, async (db) => {
      const { rows } = await db.query<{ country: string | null }>(
        'SELECT country FROM user_onboarding_state WHERE user_id = $1 LIMIT 1',
        [userId],
      )
      const minAge = minAgeForRegion(rows[0]?.country ?? regionOf(c.req.raw))
      if (age < minAge) return { allowed: false as const, minAge }
      await db.query(
        `INSERT INTO birthdays (user_id, born) VALUES ($1, $2::date)
         ON CONFLICT (user_id) DO NOTHING`,
        [userId, parsed.data.born],
      )
      await db.query(
        `INSERT INTO user_onboarding_state (user_id, step, nickname, pronoun, updated_at)
         VALUES ($1, 4, $2, $3, now())
         ON CONFLICT (user_id) DO UPDATE SET
           nickname = EXCLUDED.nickname,
           pronoun = EXCLUDED.pronoun,
           step = GREATEST(user_onboarding_state.step, 4),
           updated_at = now()`,
        [userId, parsed.data.nickname, parsed.data.pronoun],
      )
      return { allowed: true as const, minAge }
    })
    if (!result.allowed) {
      return c.json({ error: 'AGE_TOO_YOUNG', minAge: result.minAge }, 403)
    }
    return c.json({ ok: true, isAdult: age >= 18 })
  })

  app.post('/api/onboarding/complete-welcome', async (c) => {
    const userId = await requireUser(c.req.raw)
    if (!deps.pool) return c.json({ ok: true })
    await withUserScope(deps.pool, userId, async (db) => {
      await db.query(
        `INSERT INTO user_onboarding_state (user_id, step, welcome_seen_at, completed_at, updated_at)
         VALUES ($1, 4, now(), now(), now())
         ON CONFLICT (user_id) DO UPDATE SET
           welcome_seen_at = COALESCE(user_onboarding_state.welcome_seen_at, now()),
           completed_at = COALESCE(user_onboarding_state.completed_at, now()),
           updated_at = now()`,
        [userId],
      )
    })
    return c.json({ ok: true })
  })

  app.post('/api/onboarding/pledge', async (c) => {
    const userId = await requireUser(c.req.raw)
    if (!deps.pool) return c.json({ ok: true })
    await withUserScope(deps.pool, userId, async (db) => {
      await db.query(
        `INSERT INTO consent_events (user_id, doc_kind, doc_version, action, source, locale)
         VALUES ($1,'pledge',$2,'grant','explore_modal','th')`,
        [userId, LEGAL_CONFIG.docVersion],
      )
      await db.query(
        `INSERT INTO user_onboarding_state (user_id, pledge_accepted_at, updated_at)
         VALUES ($1, now(), now())
         ON CONFLICT (user_id) DO UPDATE SET
           pledge_accepted_at = COALESCE(user_onboarding_state.pledge_accepted_at, now()),
           updated_at = now()`,
        [userId],
      )
    })
    return c.json({ ok: true })
  })

  app.post('/api/onboarding/source', async (c) => {
    const userId = await requireUser(c.req.raw)
    const parsed = SourceSurveyRequest.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    if (!deps.pool) {
      return c.json({ ok: true, coinsAwarded: 0, alreadyClaimed: false })
    }
    const granted = await withUserScope(deps.pool, userId, async (db) => {
      const { rows } = await db.query<{ awarded: boolean }>(
        `INSERT INTO user_onboarding_state (user_id, source_channel, source_reward_claimed_at, updated_at)
         VALUES ($1, $2, now(), now())
         ON CONFLICT (user_id) DO UPDATE SET
           source_channel = COALESCE(user_onboarding_state.source_channel, EXCLUDED.source_channel),
           source_reward_claimed_at = COALESCE(user_onboarding_state.source_reward_claimed_at, now()),
           updated_at = now()
         RETURNING (xmax = 0 OR source_reward_claimed_at >= now() - interval '2 seconds') AS awarded`,
        [userId, parsed.data.channel],
      )
      return Boolean(rows[0]?.awarded)
    })
    let coinsAwarded = 0
    if (granted && deps.walletStore?.creditCoins) {
      await deps.walletStore
        .creditCoins({
          userId,
          promoDelta: LEGAL_CONFIG.sourceSurveyBonusCoins,
          promoTtlDays: 30,
          reason: 'source_survey',
          idempotencyKey: `source-survey:${userId}`,
        })
        .then((res) => {
          if (res.applied) coinsAwarded = LEGAL_CONFIG.sourceSurveyBonusCoins
        })
        .catch(() => undefined)
    }
    return c.json({ ok: true, coinsAwarded, alreadyClaimed: !granted })
  })

  app.post('/api/reports', async (c) => {
    const userId = await requireUser(c.req.raw)
    const parsed = ContentReportRequest.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
    if (!deps.pool) {
      return c.json({ ok: true, slaHours: LEGAL_CONFIG.reportSlaHours }, 201)
    }
    const id = await withUserScope(deps.pool, userId, async (db) => {
      const { rows } = await db.query<{ id: string }>(
        `INSERT INTO content_reports (reporter_id, target_kind, target_id, reason, detail)
         VALUES ($1,$2,$3,$4,$5)
         RETURNING id`,
        [
          userId,
          parsed.data.targetKind,
          parsed.data.targetId,
          parsed.data.reason,
          parsed.data.detail,
        ],
      )
      return rows[0]?.id ?? null
    })
    return c.json({ ok: true, id, slaHours: LEGAL_CONFIG.reportSlaHours }, 201)
  })
}
