import { randomUUID } from 'node:crypto'
import { createConnection } from 'node:net'
import { SAGA_MODEL_COIN_COST, type SagaTurnStreamEvent } from '@ep/contracts'
import { Hono } from 'hono'
import { Redis } from 'ioredis'
import { Pool } from 'pg'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { ensureOwnCreator } from '../../src/adapters/creators.ts'
import { redisConcurrencyLocks } from '../../src/adapters/distributedLimits.ts'
import { isTableRlsForced, withUserScope } from '../../src/adapters/postgres.ts'
import { PostgresWalletStore } from '../../src/adapters/wallet.ts'
import { runMigrations } from '../../src/db/migrate.ts'
import { parseApiEnv } from '../../src/lib/env.ts'
import { AppError } from '../../src/lib/errors.ts'
import { registerSagaRoutes } from '../../src/routes/saga.ts'

const DB_URL =
  process.env.TEST_DATABASE_URL ??
  process.env.DATABASE_URL ??
  'postgres://ep:ep@127.0.0.1:5432/excuse_podium'
const REDIS_URL = process.env.REDIS_URL ?? 'redis://127.0.0.1:6379'

function canReach(urlString: string, defaultPort: number): Promise<boolean> {
  try {
    const url = new URL(urlString)
    if (!['127.0.0.1', 'localhost', '::1'].includes(url.hostname)) return Promise.resolve(false)
    return new Promise((resolve) => {
      const sock = createConnection({
        host: url.hostname,
        port: Number(url.port || defaultPort),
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

const shouldRun =
  process.env.REQUIRE_POSTGRES === '1' ||
  ((await canReach(DB_URL, 5432)) && (await canReach(REDIS_URL, 6379)))

const SAGA_TABLES = [
  'story_saga_sessions',
  'story_saga_turns',
  'story_media_unlocks',
  'story_frame_clips',
  'story_frame_clip_hearts',
] as const

async function parseNdjson(res: Response): Promise<SagaTurnStreamEvent[]> {
  const text = await res.text()
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line) as SagaTurnStreamEvent)
}

describe.runIf(shouldRun)(
  'Real PostgreSQL 16 + Redis 7 Integration: v2.3.0 Saga Director, CoW Fork & Frame-Clip Reels',
  () => {
    const runId = randomUUID().replaceAll('-', '').slice(0, 10)
    const appRole = `ep_saga_rls_${runId}`
    const appPassword = `saga_${runId}_pw`
    const alice = `saga-alice-${runId}`
    const bob = `saga-bob-${runId}`
    let adminPool: Pool
    let rlsPool: Pool
    let redis: Redis
    let walletStore: PostgresWalletStore
    let app: Hono<{ Variables: { requestId: string } }>

    beforeAll(async () => {
      adminPool = new Pool({ connectionString: DB_URL, max: 4 })
      await runMigrations(adminPool)
      await adminPool.query(
        `CREATE ROLE ${appRole} LOGIN PASSWORD '${appPassword}' NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE`,
      )
      await adminPool.query(`GRANT USAGE ON SCHEMA public TO ${appRole}`)
      await adminPool.query(
        `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${appRole}`,
      )

      const appUrl = new URL(DB_URL)
      appUrl.username = appRole
      appUrl.password = appPassword
      rlsPool = new Pool({ connectionString: appUrl.toString(), max: 2 })
      redis = new Redis(REDIS_URL, { maxRetriesPerRequest: 2 })
      walletStore = new PostgresWalletStore(rlsPool)

      const env = parseApiEnv({
        DATABASE_URL: appUrl.toString(),
        REDIS_URL,
        LLM_MODE: 'mock',
        VOICE_MODE: 'mock',
        BETTER_AUTH_SECRET: 'saga-test-better-auth-secret-32-chars!!',
        ROOM_TOKEN_SECRET: 'saga-test-room-token-secret-32-chars!!',
      })

      app = new Hono<{ Variables: { requestId: string } }>()
      app.use('*', async (c, next) => {
        c.set('requestId', `req-${randomUUID().slice(0, 8)}`)
        await next()
      })
      app.onError((err, c) => {
        if (err instanceof AppError) return c.json({ error: err.code }, err.status as 400)
        throw err
      })

      registerSagaRoutes(app, {
        env,
        pool: rlsPool,
        walletStore,
        concurrencyLocks: redisConcurrencyLocks(redis),
        getUserId: async (req) => req.headers.get('x-test-user'),
      })

      await ensureOwnCreator(adminPool, alice)
      await ensureOwnCreator(adminPool, bob)
      await walletStore.creditCoins({
        userId: alice,
        paidDelta: 100,
        promoDelta: 0,
        reason: 'saga_test_seed',
        idempotencyKey: `seed-alice-${runId}`,
      })
    }, 30_000)

    afterAll(async () => {
      await redis?.quit().catch(() => {})
      await rlsPool?.end()
      if (!adminPool) return
      await adminPool.query('DELETE FROM story_frame_clips WHERE author_id = ANY($1::text[])', [
        [alice, bob],
      ])
      await adminPool.query('DELETE FROM story_media_unlocks WHERE user_id = ANY($1::text[])', [
        [alice, bob],
      ])
      await adminPool.query('DELETE FROM story_saga_sessions WHERE user_id = ANY($1::text[])', [
        [alice, bob],
      ])
      await adminPool.query('DELETE FROM wallet_accounts WHERE user_id = ANY($1::text[])', [
        [alice, bob],
      ])
      await adminPool.query('DELETE FROM creators WHERE user_id = ANY($1::text[])', [[alice, bob]])
      await adminPool.query(`REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM ${appRole}`)
      await adminPool.query(`REVOKE USAGE ON SCHEMA public FROM ${appRole}`)
      await adminPool.query(`DROP ROLE IF EXISTS ${appRole}`)
      await adminPool.end()
    })

    test('enforces ENABLE + FORCE ROW LEVEL SECURITY on all 5 Saga & Frame-Clip tables', async () => {
      for (const table of SAGA_TABLES) {
        expect(await isTableRlsForced(adminPool, table)).toBe(true)
      }
    })

    test('GET /api/solo/saga-01-astra-academy/saga-spec serves 60 nodes, 4 routes, 6 commands & strips secrets', async () => {
      const res = await app.request('/api/solo/saga-01-astra-academy/saga-spec')
      expect(res.status).toBe(200)
      const body = (await res.json()) as {
        storyId: string
        saga: {
          worldBible: {
            openings?: Array<{ id: string; scriptedFrames?: unknown[]; openingChoices?: unknown[] }>
            commands?: Array<Record<string, unknown>>
          }
          eventGraph: { nodes: Array<Record<string, unknown>> }
          totalMediaCount: number
        }
      }
      expect(body.storyId).toBe('saga-01-astra-academy')
      expect(body.saga.eventGraph.nodes).toHaveLength(60)
      expect(body.saga.totalMediaCount).toBeGreaterThanOrEqual(20)
      expect(body.saga.worldBible.openings?.length).toBe(4)
      expect(body.saga.worldBible.openings?.[0]?.scriptedFrames?.length).toBe(10)
      expect(body.saga.worldBible.openings?.[0]?.openingChoices?.length).toBe(4)
      expect(body.saga.worldBible.commands?.length).toBe(6)
      for (const cmd of body.saga.worldBible.commands ?? []) {
        expect(cmd.directive).toBeUndefined()
      }
      for (const node of body.saga.eventGraph.nodes) {
        expect(node.directorBrief).toBeUndefined()
      }
    })

    test('end-to-end streaming turn, RLS isolation, O(1) CoW fork & server-derived Frame-Clip Reels with cross-user hearts', async () => {
      // 1. Alice starts Astra Academy (Turn 1 = 0 coins)
      const startRes = await app.request('/api/solo/saga-01-astra-academy/saga-turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-test-user': alice },
        body: JSON.stringify({
          locale: 'th',
          modelTier: 'aurora',
          action: { kind: 'start', persona: { name: 'คาเอล', role: 'สามัญชนไร้มานา' } },
        }),
      })
      expect(startRes.status).toBe(200)
      expect(startRes.headers.get('x-accel-buffering')).toBe('no')
      const startEvents = await parseNdjson(startRes)
      const meta = startEvents.find((e) => e.t === 'meta')
      const beats1 = startEvents.filter((e) => e.t === 'beat')
      const end1 = startEvents.find((e) => e.t === 'turn_end')
      expect(meta?.t).toBe('meta')
      if (meta?.t === 'meta') {
        for (const u of meta.preloadUrls) expect(u.startsWith('/')).toBe(true)
      }
      expect(beats1.length).toBeGreaterThanOrEqual(4)
      for (const b of beats1) {
        if (b.t === 'beat') {
          expect(b.frame.media.backdropUrl?.startsWith('/')).toBe(true)
          if (b.frame.media.speakerUrl) expect(b.frame.media.speakerUrl.startsWith('/')).toBe(true)
          if (b.frame.media.speakerBlinkUrl) {
            expect(b.frame.media.speakerBlinkUrl.startsWith('/')).toBe(true)
          }
        }
      }
      expect(end1?.t).toBe('turn_end')
      if (end1?.t !== 'turn_end') throw new Error('expected turn_end')
      expect(end1.coinsCharged).toBe(0)
      const sessionId = end1.session.sessionId

      // 2. Alice plays Turn 2 freeform action (aurora tier = 5 coins; promo deducted before paid)
      const beforeWallet = await walletStore.getOrInitWallet(alice)
      const turn2Res = await app.request('/api/solo/saga-01-astra-academy/saga-turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-test-user': alice },
        body: JSON.stringify({
          locale: 'th',
          sessionId,
          modelTier: 'aurora',
          action: { kind: 'freeform', text: 'วางมือลงบนลูกแก้ววัดระดับแล้วท้าสการ์เล็ตดวลดาบ!' },
        }),
      })
      expect(turn2Res.status).toBe(200)
      const turn2Events = await parseNdjson(turn2Res)
      const end2 = turn2Events.find((e) => e.t === 'turn_end')
      if (end2?.t !== 'turn_end') throw new Error('expected turn_end on turn 2')
      expect(end2.coinsCharged).toBe(SAGA_MODEL_COIN_COST.aurora)
      expect(end2.session.frameCount).toBeGreaterThan(end1.session.frameCount)

      const aliceWallet = await walletStore.getOrInitWallet(alice)
      expect(aliceWallet.totalBalance).toBe(beforeWallet.totalBalance - SAGA_MODEL_COIN_COST.aurora)

      // 3. Cross-User RLS Isolation: Bob CANNOT read Alice's session, turns, or unlocks!
      const bobSessionRows = await withUserScope(rlsPool, bob, (db) =>
        db.query('SELECT id FROM story_saga_sessions WHERE id = $1', [sessionId]),
      )
      expect(bobSessionRows.rows).toHaveLength(0)

      const bobTurnsRows = await withUserScope(rlsPool, bob, (db) =>
        db.query('SELECT turn_index FROM story_saga_turns WHERE session_id = $1', [sessionId]),
      )
      expect(bobTurnsRows.rows).toHaveLength(0)

      const bobHttpSession = await app.request(
        `/api/solo/saga-01-astra-academy/saga-session?sessionId=${sessionId}`,
        { headers: { 'x-test-user': bob } },
      )
      expect(bobHttpSession.status).toBe(200)
      const bobHttpData = (await bobHttpSession.json()) as { session: unknown; frames: unknown[] }
      expect(bobHttpData.session).toBeNull()
      expect(bobHttpData.frames).toEqual([])

      // Bob cannot fork Alice's session or clip Alice's session
      const bobForkRes = await app.request('/api/solo/saga-01-astra-academy/saga-fork', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-test-user': bob },
        body: JSON.stringify({ sessionId, frameIndex: 2 }),
      })
      expect(bobForkRes.status).toBe(404)

      const bobClipRes = await app.request('/api/frame-clips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-test-user': bob },
        body: JSON.stringify({
          sessionId,
          startFrame: 1,
          endFrame: 4,
          title: 'Stolen clip attempt',
          caption: '',
          coverFrameIndex: 0,
          isPublic: true,
        }),
      })
      expect(bobClipRes.status).toBe(404)

      // 4. O(1) Copy-on-Write Fork by Alice at frame 3
      const forkRes = await app.request('/api/solo/saga-01-astra-academy/saga-fork', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-test-user': alice },
        body: JSON.stringify({ sessionId, frameIndex: 3 }),
      })
      expect(forkRes.status).toBe(201)
      const forkData = (await forkRes.json()) as {
        session: { sessionId: string; parentSessionId: string; forkFrameIndex: number }
        frames: Array<{ frameIndex: number }>
      }
      expect(forkData.session.parentSessionId).toBe(sessionId)
      expect(forkData.session.forkFrameIndex).toBe(3)
      expect(forkData.frames.map((f) => f.frameIndex)).toEqual([1, 2, 3])

      // Verify O(1) storage: fork has 0 duplicated rows in story_saga_turns yet!
      const forkOwnTurns = await withUserScope(rlsPool, alice, (db) =>
        db.query('SELECT turn_index FROM story_saga_turns WHERE session_id = $1', [
          forkData.session.sessionId,
        ]),
      )
      expect(forkOwnTurns.rows).toHaveLength(0)

      // 5. Server-Derived Interactive Frame-Clip Reel published by Alice & hearted by Bob under FORCE RLS
      const clipRes = await app.request('/api/frame-clips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-test-user': alice },
        body: JSON.stringify({
          sessionId,
          startFrame: 1,
          endFrame: 4,
          title: 'วินาทีลูกแก้ววัดระดับแตก!',
          caption: 'สามัญชนไร้มานาทำให้ทั้งโถงเงียบกริบ',
          coverFrameIndex: 1,
          isPublic: true,
        }),
      })
      expect(clipRes.status).toBe(201)
      const { clip } = (await clipRes.json()) as {
        clip: { id: string; framesSnapshot: unknown[]; heartsCount: number }
      }
      expect(clip.framesSnapshot).toHaveLength(4)

      // Bob hearts Alice's public clip (proves FORCE RLS works cleanly across users!)
      const heartRes = await app.request(`/api/frame-clips/${clip.id}/heart`, {
        method: 'PUT',
        headers: { 'x-test-user': bob },
      })
      expect(heartRes.status).toBe(200)
      expect(await heartRes.json()).toEqual({ heartsCount: 1, isHearted: true })

      // Public feed shows heartsCount=1 and isHearted=true for Bob
      const listRes = await app.request('/api/frame-clips?storyId=saga-01-astra-academy', {
        headers: { 'x-test-user': bob },
      })
      expect(listRes.status).toBe(200)
      const listData = (await listRes.json()) as {
        clips: Array<{ id: string; heartsCount: number; isHearted: boolean }>
      }
      const listed = listData.clips.find((c) => c.id === clip.id)
      expect(listed).toMatchObject({ id: clip.id, heartsCount: 1, isHearted: true })

      // Bob unhearts
      const unheartRes = await app.request(`/api/frame-clips/${clip.id}/heart`, {
        method: 'DELETE',
        headers: { 'x-test-user': bob },
      })
      expect(unheartRes.status).toBe(200)
      expect(await unheartRes.json()).toEqual({ heartsCount: 0, isHearted: false })
    })

    test('strict login gate rejects unauthenticated /saga-turn and /saga-tts with 401 while keeping /saga-spec public', async () => {
      const turnRes = await app.request('/api/solo/saga-01-astra-academy/saga-turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ locale: 'th', action: { kind: 'start' } }),
      })
      expect(turnRes.status).toBe(401)

      const ttsRes = await app.request('/api/solo/saga-01-astra-academy/saga-tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: 'สวัสดีค่ะ',
          speaker: 'selena',
          speed: 1.15,
          style: 'soft',
          locale: 'th',
        }),
      })
      expect(ttsRes.status).toBe(401)

      const slashRes = await app.request('/api/solo/saga-01-astra-academy/saga-turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-test-user': alice },
        body: JSON.stringify({
          locale: 'th',
          modelTier: 'spark',
          action: { kind: 'freeform', text: '/ไดอารี่' },
        }),
      })
      expect(slashRes.status).toBe(200)
      const slashEvents = await parseNdjson(slashRes)
      expect(slashEvents.some((e) => e.t === 'turn_end')).toBe(true)
    })
  },
)
