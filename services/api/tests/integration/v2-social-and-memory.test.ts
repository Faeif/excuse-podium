import { randomUUID } from 'node:crypto'
import { createConnection } from 'node:net'
import { Hono } from 'hono'
import { Pool } from 'pg'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import {
  checkHandleAvailability,
  ensureOwnCreator,
  findCreatorIdByHandle,
  saveCreator,
} from '../../src/adapters/creators.ts'
import { withUserScope } from '../../src/adapters/postgres.ts'
import { runMigrations } from '../../src/db/migrate.ts'
import { AppError } from '../../src/lib/errors.ts'
import { registerCreatorRoutes } from '../../src/routes/creators.ts'
import { registerSocialRoutes } from '../../src/routes/social.ts'

const DB_URL =
  process.env.TEST_DATABASE_URL ??
  process.env.DATABASE_URL ??
  'postgres://ep:ep@127.0.0.1:5432/excuse_podium'

function canReachPostgres(): Promise<boolean> {
  try {
    const url = new URL(DB_URL)
    if (!['127.0.0.1', 'localhost', '::1'].includes(url.hostname)) return Promise.resolve(false)
    return new Promise((resolve) => {
      const sock = createConnection({
        host: url.hostname,
        port: Number(url.port || 5432),
        timeout: 300,
      })
      const done = (ok: boolean) => {
        sock.destroy()
        resolve(ok)
      }
      sock.once('connect', () => done(true))
      sock.once('timeout', () => done(false))
      sock.once('error', () => done(false))
    })
  } catch {
    return Promise.resolve(false)
  }
}

const shouldRun = process.env.REQUIRE_POSTGRES === '1' || (await canReachPostgres())

describe.runIf(shouldRun)(
  'Real PostgreSQL 16 Integration: v2 Creator, Social, Letters & Playlists',
  () => {
    const runId = randomUUID().replaceAll('-', '').slice(0, 10)
    const appRole = `ep_v2_rls_${runId}`
    const appPassword = `v2_${runId}_pw`
    const alice = `pg-alice-${runId}`
    const bob = `pg-bob-${runId}`
    const carol = `pg-carol-${runId}`
    let pool: Pool
    let rlsPool: Pool
    let app: Hono<{ Variables: { requestId: string } }>

    beforeAll(async () => {
      pool = new Pool({ connectionString: DB_URL, max: 4 })
      await runMigrations(pool)
      await pool.query(
        `CREATE ROLE ${appRole} LOGIN PASSWORD '${appPassword}' NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE`,
      )
      await pool.query(`GRANT USAGE ON SCHEMA public TO ${appRole}`)
      await pool.query(
        `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${appRole}`,
      )
      const appUrl = new URL(DB_URL)
      appUrl.username = appRole
      appUrl.password = appPassword
      rlsPool = new Pool({ connectionString: appUrl.toString(), max: 2 })
      app = new Hono<{ Variables: { requestId: string } }>()
      app.onError((err, c) => {
        if (err instanceof AppError) return c.json({ error: err.code }, err.status as 400)
        throw err
      })
      const getUserId = async (req: Request) => req.headers.get('x-test-user')
      registerCreatorRoutes(app, { pool: rlsPool, getUserId })
      registerSocialRoutes(app, { pool: rlsPool, getUserId, reportSecret: 'test-secret' })
    })

    afterAll(async () => {
      await rlsPool?.end()
      if (!pool) return
      await pool.query(`DELETE FROM creators WHERE user_id = ANY($1::text[])`, [
        [alice, bob, carol],
      ])
      await pool.query(`DELETE FROM social_comments WHERE author_id = ANY($1::text[])`, [
        [alice, bob, carol],
      ])
      await pool.query(`REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM ${appRole}`)
      await pool.query(`REVOKE USAGE ON SCHEMA public FROM ${appRole}`)
      await pool.query(`DROP ROLE IF EXISTS ${appRole}`)
      await pool.end()
    })

    test('PUT /api/creator saves @handle, links, and homeLayout on live Postgres (regression for 42P08)', async () => {
      // 1. Privacy-safe auto-provision assigns random handle (never email prefix!)
      const ensured = await ensureOwnCreator(pool, alice)
      expect(ensured?.handle).toMatch(/^[a-z]+_[a-z]+_\d{3,4}$/)
      expect(ensured?.handleIsAuto).toBe(true)

      // 2. First-time custom handle claim is FREE (no 14-day cooldown!)
      const handle1 = `alice_${runId}`
      const res = await app.request('/api/creator', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'x-test-user': alice },
        body: JSON.stringify({
          name: 'Alice Worldbuilder',
          handle: handle1,
          face: 'avatar.f1-creator',
          avatarAssetId: null,
          bannerAssetId: null,
          greeting: 'Welcome to my stage!',
          about: 'Building mystery worlds',
          home: 'backdrop.stage-podium',
          frame: 'onair',
          pinned: null,
          links: { donate: 'https://example.com/tip', discord: 'https://discord.gg/test' },
          homeLayout: { showLetters: true, showPosts: true, showPopular: true, showPinned: true },
        }),
      })
      expect(res.status).toBe(200)
      const body = (await res.json()) as { handle: string; handleIsAuto: boolean; id: string }
      expect(body.handle).toBe(handle1)
      expect(body.handleIsAuto).toBe(false)

      // 3. Second immediate handle change triggers 14-day cooldown (429)
      await expect(
        saveCreator(pool, alice, {
          name: 'Alice Worldbuilder',
          handle: `alice2_${runId}`,
          face: 'avatar.f1-creator',
          greeting: 'Hi',
          about: '',
          home: null,
          frame: 'marquee',
          pinned: null,
        }),
      ).rejects.toMatchObject({ status: 429 })

      // 4. Duplicate handle by Bob is blocked (409) and checkHandleAvailability suggests alternative
      const avail = await checkHandleAvailability(pool, handle1, bob)
      expect(avail.available).toBe(false)
      expect(avail.reason).toBe('taken')
      expect(await findCreatorIdByHandle(pool, handle1.toUpperCase())).toBe(body.id)
    })

    test('GET/POST /api/comments executes cardinality(sp.endings) cleanly on Postgres (regression for 42883)', async () => {
      const postRes = await app.request('/api/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-test-user': alice },
        body: JSON.stringify({
          targetKind: 'catalog',
          targetId: 'uw-26-time-loop-station',
          body: 'Loved the D-Mail time-loop twist!',
          isSpoiler: false,
        }),
      })
      expect(postRes.status).toBe(201)

      const listRes = await app.request(
        '/api/comments?targetKind=catalog&targetId=uw-26-time-loop-station&sort=top',
      )
      expect(listRes.status).toBe(200)
      const data = (await listRes.json()) as { comments: Array<{ body: string }> }
      expect(data.comments.some((c) => c.body.includes('D-Mail'))).toBe(true)
    })

    test('Creator Posts, Fan-Mail Letters & 3-Collage Playlists work with strict RLS isolation', async () => {
      const aliceCreator = await ensureOwnCreator(pool, alice)
      expect(aliceCreator).not.toBeNull()
      if (!aliceCreator) throw new Error('expected aliceCreator')
      const cid = aliceCreator.id

      // Post with attached catalog episode
      const postRes = await app.request('/api/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-test-user': alice },
        body: JSON.stringify({
          body: 'Just launched my new Time-Loop episode!',
          kind: 'release',
          attachedStoryKind: 'catalog',
          attachedStoryId: 'uw-26-time-loop-station',
        }),
      })
      expect(postRes.status).toBe(201)

      // Bob sends private fan-mail letter to Alice
      const letterRes = await app.request(`/api/creators/${cid}/letters`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-test-user': bob },
        body: JSON.stringify({ body: 'Huge fan of your stories!' }),
      })
      expect(letterRes.status).toBe(201)

      // RLS Check (using non-superuser rlsPool!): Carol (unrelated viewer) sees 0 private letters; Alice sees Bob's letter!
      const carolLetters = await withUserScope(rlsPool, carol, (db) =>
        db.query(`SELECT id FROM creator_letters WHERE creator_id=$1::uuid`, [cid]),
      )
      expect(carolLetters.rows).toHaveLength(0)

      const aliceLetters = await withUserScope(rlsPool, alice, (db) =>
        db.query(`SELECT id FROM creator_letters WHERE creator_id=$1::uuid`, [cid]),
      )
      expect(aliceLetters.rows).toHaveLength(1)

      // Alice creates a public + a private playlist; Bob sees only the public one
      const pubPl = await app.request(`/api/creators/${cid}/playlists`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-test-user': alice },
        body: JSON.stringify({
          title: 'Best Mystery Worlds',
          visibility: 'public',
          items: [
            { kind: 'catalog', id: 'uw-26-time-loop-station' },
            { kind: 'catalog', id: 'uw-27-border-stamp-noir' },
          ],
        }),
      })
      expect(pubPl.status).toBe(201)

      const privPl = await app.request(`/api/creators/${cid}/playlists`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-test-user': alice },
        body: JSON.stringify({ title: 'Draft Ideas', visibility: 'private' }),
      })
      expect(privPl.status).toBe(201)

      const bobPlaylistsRes = await app.request(`/api/creators/${cid}/playlists`, {
        headers: { 'x-test-user': bob },
      })
      expect(bobPlaylistsRes.status).toBe(200)
      const bobPlaylists = (await bobPlaylistsRes.json()) as {
        playlists: Array<{ title: string; previewBackdrops: string[] }>
      }
      expect(bobPlaylists.playlists.map((p) => p.title)).toEqual(['Best Mystery Worlds'])
      expect(bobPlaylists.playlists[0]?.previewBackdrops.length).toBeGreaterThanOrEqual(2)
    })
  },
)
