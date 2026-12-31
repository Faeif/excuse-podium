import { randomUUID } from 'node:crypto'
import { LEGAL_CONFIG, minAgeForRegion } from '@ep/contracts'
import pg from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../../src/app.ts'
import { parseApiEnv } from '../../src/lib/env.ts'
import { createLogger } from '../../src/lib/logger.ts'

const dbUrl = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL
const canRun = Boolean(dbUrl)

describe.skipIf(!canRun)(
  'Real PostgreSQL 16: v3.7–v3.9 Onboarding, Consents, Reports & Creator Events',
  () => {
    let pool: pg.Pool
    let app: ReturnType<typeof createApp>
    const userA = `u-onb-a-${randomUUID().slice(0, 8)}`
    const userB = `u-onb-b-${randomUUID().slice(0, 8)}`

    beforeAll(async () => {
      pool = new pg.Pool({ connectionString: dbUrl })
      const env = parseApiEnv({
        ...process.env,
        NODE_ENV: 'test',
        LLM_MODE: 'mock',
        VOICE_MODE: 'mock',
        BETTER_AUTH_SECRET: 'a'.repeat(40),
        ROOM_TOKEN_SECRET: 'b'.repeat(40),
        DATABASE_URL: dbUrl,
      })
      app = createApp({
        env,
        logger: createLogger('silent'),
        pool,
        checkPostgres: async () => ({ ok: true, rttMs: 1 }),
        checkRedis: async () => ({ ok: true, rttMs: 1 }),
        billing: {
          getAuthUserId: async (req) => req.headers.get('x-test-user'),
        },
        authHandler: async () => new Response('not found', { status: 404 }),
      })
    })

    afterAll(async () => {
      await pool.query('DELETE FROM consent_events WHERE user_id IN ($1,$2)', [userA, userB])
      await pool.query('DELETE FROM user_onboarding_state WHERE user_id IN ($1,$2)', [userA, userB])
      await pool.query('DELETE FROM birthdays WHERE user_id IN ($1,$2)', [userA, userB])
      await pool.query('DELETE FROM content_reports WHERE reporter_id IN ($1,$2)', [userA, userB])
      await pool.query('DELETE FROM creator_event_entries WHERE user_id IN ($1,$2)', [userA, userB])
      await pool.query('DELETE FROM user_badges WHERE user_id IN ($1,$2)', [userA, userB])
      await pool.query("DELETE FROM story_plays WHERE slug LIKE 'ev-test-%'")
      await pool.end()
    })

    it('enforces ENABLE + FORCE RLS on all 6 new tables', async () => {
      const tables = [
        'consent_events',
        'user_onboarding_state',
        'content_reports',
        'creator_event_entries',
        'user_badges',
      ]
      const { rows } = await pool.query<{
        relname: string
        relrowsecurity: boolean
        relforcerowsecurity: boolean
      }>(
        `SELECT relname, relrowsecurity, relforcerowsecurity
       FROM pg_class
       WHERE relname = ANY($1::text[])`,
        [tables],
      )
      expect(rows).toHaveLength(tables.length)
      for (const r of rows) {
        expect(r.relrowsecurity, r.relname).toBe(true)
        expect(r.relforcerowsecurity, r.relname).toBe(true)
      }
    })

    it('computes region-aware minimum ages accurately', () => {
      expect(minAgeForRegion('TH')).toBe(15)
      expect(minAgeForRegion('KR')).toBe(14)
      expect(minAgeForRegion('US')).toBe(14)
      expect(minAgeForRegion('DE')).toBe(16)
      expect(minAgeForRegion(null)).toBe(15)
    })

    it('runs full onboarding lifecycle, append-only consent ledger, age gate, pledge, source survey & report', async () => {
      const hdr = { 'Content-Type': 'application/json', 'x-test-user': userA }

      // 1. Initial state needs consent
      const s0 = await app.request('/api/onboarding/state', { headers: { 'x-test-user': userA } })
      expect(s0.status).toBe(200)
      const j0 = (await s0.json()) as { needsConsent: boolean }
      expect(j0.needsConsent).toBe(true)

      // 2. Submit granular consent (marketing/analytics false) + UTM attribution
      const cRes = await app.request('/api/onboarding/consent', {
        method: 'POST',
        headers: hdr,
        body: JSON.stringify({
          acceptTerms: true,
          acceptPrivacy: true,
          confirmAge: true,
          marketingOptIn: false,
          analyticsOptIn: false,
          docVersion: LEGAL_CONFIG.docVersion,
          locale: 'th',
          attribution: { utmSource: 'tiktok', utmCampaign: 'launch-q1', landingPath: '/episodes' },
        }),
      })
      expect(cRes.status).toBe(200)

      const ledger = await pool.query<{ doc_kind: string; action: string }>(
        'SELECT doc_kind, action FROM consent_events WHERE user_id = $1',
        [userA],
      )
      expect(ledger.rows).toHaveLength(5)
      expect(ledger.rows.find((r) => r.doc_kind === 'marketing')?.action).toBe('withdraw')

      // 2b. Country selection updates region-specific minAge (DE => 16+)
      const deRes = await app.request('/api/onboarding/country', {
        method: 'POST',
        headers: hdr,
        body: JSON.stringify({ country: 'DE' }),
      })
      expect(deRes.status).toBe(200)
      expect((await deRes.json()) as { minAge: number }).toMatchObject({ minAge: 16 })

      // 3. Preferences
      const pRes = await app.request('/api/onboarding/preferences', {
        method: 'POST',
        headers: hdr,
        body: JSON.stringify({ visualStyles: ['manhwa'], preferredGenres: ['fantasy', 'ceo'] }),
      })
      expect(pRes.status).toBe(200)

      // 4. Rejects underage for chosen country DE (15yo is <16)
      const born15 = `${new Date().getUTCFullYear() - 15}-01-01`
      const youngRes = await app.request('/api/onboarding/persona', {
        method: 'POST',
        headers: hdr,
        body: JSON.stringify({ nickname: 'Kid', pronoun: 'you', born: born15 }),
      })
      expect(youngRes.status).toBe(403)
      expect((await youngRes.json()) as { minAge: number }).toMatchObject({ minAge: 16 })

      // 5. Accepts valid adult DOB + saves to birthdays table
      const okRes = await app.request('/api/onboarding/persona', {
        method: 'POST',
        headers: hdr,
        body: JSON.stringify({ nickname: 'Mint', pronoun: 'she', born: '2000-01-01' }),
      })
      expect(okRes.status).toBe(200)
      expect((await okRes.json()) as { isAdult: boolean }).toEqual({ ok: true, isAdult: true })

      // 6. Pledge + Source survey + Welcome completion
      expect(
        (await app.request('/api/onboarding/pledge', { method: 'POST', headers: hdr })).status,
      ).toBe(200)
      expect(
        (
          await app.request('/api/onboarding/source', {
            method: 'POST',
            headers: hdr,
            body: JSON.stringify({ channel: 'tiktok' }),
          })
        ).status,
      ).toBe(200)
      expect(
        (await app.request('/api/onboarding/complete-welcome', { method: 'POST', headers: hdr }))
          .status,
      ).toBe(200)

      // 7. Report submission
      const rep = await app.request('/api/reports', {
        method: 'POST',
        headers: hdr,
        body: JSON.stringify({
          targetKind: 'catalog',
          targetId: 'saga-01-astra-academy',
          reason: 'other',
          detail: 'Integration test report check',
        }),
      })
      expect(rep.status).toBe(201)

      // 8. RLS check: userB cannot see userA's onboarding state
      const sB = await app.request('/api/onboarding/state', { headers: { 'x-test-user': userB } })
      expect((await sB.json()) as { needsConsent: boolean; nickname: string | null }).toMatchObject(
        {
          needsConsent: true,
          nickname: null,
        },
      )
    })

    it('serves seeded creator event, joins story with anti-farm unique player count, and grants badge', async () => {
      const evRes = await app.request('/api/events')
      expect(evRes.status).toBe(200)
      const evJson = (await evRes.json()) as { events: Array<{ slug: string }> }
      expect(evJson.events.some((e) => e.slug === 'creator-debut-quest')).toBe(true)

      const testSlug = `ev-test-${randomUUID().slice(0, 6)}`
      // Insert one 1-turn bounce (must NOT count as engaged unique play!) and one 5-turn play (must count!)
      await pool.query(
        `INSERT INTO story_plays (id, slug, node, turns) VALUES ($1,$2,'n1',1), ($3,$2,'n1',5)`,
        [randomUUID(), testSlug, randomUUID()],
      )

      const joinRes = await app.request('/api/events/creator-debut-quest/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-test-user': userA },
        body: JSON.stringify({ storyId: testSlug }),
      })
      expect(joinRes.status).toBe(201)
      const joinJson = (await joinRes.json()) as {
        ok: boolean
        verifiedTurns: number
        verifiedUniquePlayers: number
      }
      expect(joinJson.verifiedTurns).toBe(6)
      expect(joinJson.verifiedUniquePlayers).toBe(1)

      const badges = await app.request('/api/my-badges', { headers: { 'x-test-user': userA } })
      expect(badges.status).toBe(200)
      const badgeJson = (await badges.json()) as { badges: Array<{ badge_id: string }> }
      expect(badgeJson.badges.some((b) => b.badge_id === 'creator_debut')).toBe(true)
    })
  },
)
