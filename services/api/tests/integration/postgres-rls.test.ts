import { randomUUID } from 'node:crypto'
import { createConnection } from 'node:net'
import { getMigrations } from 'better-auth/db/migration'
import { Hono } from 'hono'
import { Pool } from 'pg'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { PostgresClonedVoiceStore } from '../../src/adapters/clonedVoices.ts'
import { PostgresDmHistoryStore } from '../../src/adapters/dmHistory.ts'
import {
  isTableRlsForced,
  withDmScope,
  withMatchScope,
  withUserScope,
} from '../../src/adapters/postgres.ts'
import { PostgresWalletStore } from '../../src/adapters/wallet.ts'
import { runMigrations } from '../../src/db/migrate.ts'
import { hashNormalizedMailbox, WELCOME_PROMO_COINS } from '../../src/domain/billing.ts'
import { createAuth } from '../../src/lib/auth.ts'
import { parseApiEnv } from '../../src/lib/env.ts'
import { AppError } from '../../src/lib/errors.ts'
import { deleteAllUserAccountData } from '../../src/routes/account.ts'
import { registerEpisodeRoutes } from '../../src/routes/episodes.ts'

const ADMIN_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  process.env.DATABASE_URL ??
  'postgres://ep:ep_dev_password@127.0.0.1:5432/excuse_podium'

function isLocalHost(urlString: string): boolean {
  try {
    const { hostname } = new URL(urlString)
    return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '::1'
  } catch {
    return false
  }
}

function canReachPostgres(): Promise<boolean> {
  if (!isLocalHost(ADMIN_DATABASE_URL)) return Promise.resolve(false)
  const url = new URL(ADMIN_DATABASE_URL)
  return new Promise((resolve) => {
    const socket = createConnection({
      host: url.hostname,
      port: Number(url.port || 5432),
      timeout: 300,
    })
    const finish = (reachable: boolean) => {
      socket.destroy()
      resolve(reachable)
    }
    socket.once('connect', () => finish(true))
    socket.once('timeout', () => finish(false))
    socket.once('error', () => finish(false))
  })
}

const shouldRun = process.env.REQUIRE_POSTGRES === '1' || (await canReachPostgres())

const PROTECTED_TABLES = [
  'wallet_accounts',
  'wallet_ledger',
  'promo_redemptions',
  'cloned_voices',
  'dm_messages',
  'matches',
  'match_players',
  'ending_unlocks',
] as const

describe.runIf(shouldRun)('PostgreSQL Defense-in-Depth Row-Level Security (RLS)', () => {
  const runId = randomUUID().replaceAll('-', '').slice(0, 12)
  const appRole = `ep_rls_app_${runId}`
  const appPassword = `rls_${runId}_pw`
  const aliceId = `rls-alice-${runId}`
  const bobId = `rls-bob-${runId}`
  const roomA = 'R327'
  const roomB = 'K7M9'
  const aliceVoiceId = `voice-alice-${runId}`
  const bobVoiceId = `voice-bob-${runId}`
  const aliceDmTurnId = `dm-alice-${runId}`
  const promoCode = `RLS${runId.slice(0, 6).toUpperCase()}`

  let adminPool: Pool
  let rlsPool: Pool

  beforeAll(async () => {
    adminPool = new Pool({ connectionString: ADMIN_DATABASE_URL, max: 2 })
    // Verify migrations 001 + 002 run cleanly and idempotently on live Postgres
    await runMigrations(adminPool)
    const secondPass = await runMigrations(adminPool)
    expect(secondPass.applied).toEqual([])
    const authEnv = parseApiEnv({
      DATABASE_URL: ADMIN_DATABASE_URL,
      REDIS_URL: 'redis://127.0.0.1:6379/1',
      BETTER_AUTH_SECRET: 'rls-test-better-auth-secret-32-chars!!',
      ROOM_TOKEN_SECRET: 'rls-test-room-token-secret-32-chars!!',
    })
    await (await getMigrations(createAuth(adminPool, authEnv).options)).runMigrations()

    // Seed a dedicated promo code for isolated test redemption
    await adminPool.query(
      `INSERT INTO promo_codes (code, coins, max_redemptions)
       VALUES ($1, 25, 10)
       ON CONFLICT (code) DO NOTHING`,
      [promoCode],
    )

    // Create a NOSUPERUSER NOBYPASSRLS role matching Neon's non-superuser runtime privileges
    await adminPool.query(
      `CREATE ROLE ${appRole} LOGIN PASSWORD '${appPassword}' NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE`,
    )
    await adminPool.query(`GRANT USAGE ON SCHEMA public TO ${appRole}`)
    await adminPool.query(
      `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${appRole}`,
    )

    const appUrl = new URL(ADMIN_DATABASE_URL)
    appUrl.username = appRole
    appUrl.password = appPassword
    // Pool(max: 1) proves transaction-local set_config(..., true) never leaks across pooled connection reuse
    rlsPool = new Pool({ connectionString: appUrl.toString(), max: 1 })
  }, 30_000)

  afterAll(async () => {
    await rlsPool?.end()
    if (adminPool) {
      await adminPool.query('DELETE FROM ending_unlocks WHERE user_id IN ($1, $2)', [
        aliceId,
        bobId,
      ])
      await adminPool.query('DELETE FROM matches WHERE host_user_id IN ($1, $2)', [aliceId, bobId])
      await adminPool.query('DELETE FROM dm_messages WHERE player_id IN ($1, $2)', [aliceId, bobId])
      await adminPool.query('DELETE FROM cloned_voices WHERE user_id IN ($1, $2)', [aliceId, bobId])
      await adminPool.query('DELETE FROM wallet_accounts WHERE user_id IN ($1, $2)', [
        aliceId,
        bobId,
      ])
      await adminPool.query('DELETE FROM promo_codes WHERE code = $1', [promoCode])
      await adminPool.query(`REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM ${appRole}`)
      await adminPool.query(`REVOKE USAGE ON SCHEMA public FROM ${appRole}`)
      await adminPool.query(`DROP ROLE IF EXISTS ${appRole}`)
      await adminPool.end()
    }
  })

  test('enables ENABLE + FORCE ROW LEVEL SECURITY on all 8 app-owned tables (and keeps promo_codes readable)', async () => {
    for (const table of PROTECTED_TABLES) {
      expect(await isTableRlsForced(adminPool, table)).toBe(true)
    }
    expect(await isTableRlsForced(adminPool, 'promo_codes')).toBe(false)

    // Verify the test app role truly has NOSUPERUSER + NOBYPASSRLS
    const roleCheck = await rlsPool.query<{ rolsuper: boolean; rolbypassrls: boolean }>(
      'SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user',
    )
    expect(roleCheck.rows[0]).toEqual({ rolsuper: false, rolbypassrls: false })
  })

  test('a signed-out visitor can open a published share link, but never a draft', async () => {
    const app = new Hono<{ Variables: { requestId: string } }>()
    app.onError((e, c) => {
      if (e instanceof AppError) return c.json({ error: e.code }, e.status)
      throw e
    })
    registerEpisodeRoutes(app, { pool: rlsPool, getAuthUserId: async () => aliceId })
    const shareSlug = randomUUID()
    const episode = {
      id: 'made-by-alice',
      backdrop: 'backdrop.dorm-night',
      cast: [{ id: 'cast-1', role: 'lead', asset: 'avatar.x1-cat' }],
      situations: ['s1'],
      storyBoard: [{ id: 'end', kind: 'ending', nextBlockIds: [] }],
      shareSlug,
      status: 'draft',
      format: 'party',
      hiddenLore: 'แมวเป็นคนทำ',
      text: {
        locale: 'th',
        title: 'ใครกินเค้ก',
        tagline: 'มีรอยเท้าแมว',
        situation: 'คุณยืนอยู่หน้าเค้กที่หายไปครึ่งก้อน',
        cast: { 'cast-1': { name: 'ส้ม', bio: 'ทำหน้าไม่รู้เรื่อง' } },
        blockTitles: {},
      },
    }
    const send = (method: string, path: string, body?: unknown) =>
      app.request(path, {
        method,
        headers: { 'content-type': 'application/json', 'X-Idempotency-Key': randomUUID() },
        body: body ? JSON.stringify(body) : undefined,
      })
    const created = await send('POST', '/api/episodes', episode)
    expect(created.status).toBe(201)
    const { id } = await created.json()
    expect((await send('GET', `/api/shared-episodes/${shareSlug}`)).status).toBe(404)

    await send('PUT', `/api/episodes/${id}`, { ...episode, status: 'published' })
    const shared = await send('GET', `/api/shared-episodes/${shareSlug}`)
    expect(shared.status).toBe(200)
    expect(await shared.text()).not.toContain('แมวเป็นคนทำ')

    expect((await send('DELETE', `/api/episodes/${id}`)).status).toBe(204)
  }, 20_000)

  test('coins for the AI are set aside, charged once, and come back when an answer is lost', async () => {
    const wallets = new PostgresWalletStore(rlsPool)
    const user = `ai-${randomUUID()}`
    const have = async (now?: Date) => {
      const { aiTrialBalance, paidBalance } = await wallets.getOrInitWallet(user, now)
      return [aiTrialBalance, paidBalance]
    }
    await wallets.creditCoins({
      userId: user,
      paidDelta: 50,
      reason: 'test',
      idempotencyKey: `bought:${user}`,
    })
    expect(await wallets.holdAiCoins(user, `a:${user}`, 60)).toBe(60)
    expect(await have()).toEqual([0, 10])
    expect(await wallets.holdAiCoins(user, `b:${user}`, 60)).toBe(10)
    expect(await wallets.holdAiCoins(user, `c:${user}`, 60)).toBe(0)
    await wallets.settleAiCoins(user, `a:${user}`, 22.2)
    await wallets.settleAiCoins(user, `a:${user}`, 0)
    expect(await have()).toEqual([0, 37])
    // Nobody ever settled b: its answer was lost.
    expect(await have(new Date(Date.now() + 16 * 60_000))).toEqual([0, 47])
    await wallets.settleAiCoins(user, `b:${user}`, 10)
    expect(await have()).toEqual([0, 47])
  })

  test('enforces fail-closed zero-row reads, cross-user isolation without WHERE, and rejects spoofed writes across stores', async () => {
    const walletStore = new PostgresWalletStore(rlsPool)
    const voiceStore = new PostgresClonedVoiceStore(rlsPool)
    const dmStore = new PostgresDmHistoryStore(rlsPool)

    // 1. Alice performs full real operations under RLS-enforced least-privilege pool
    const aliceWallet = await walletStore.getOrInitWallet(aliceId)
    expect(aliceWallet.totalBalance).toBe(WELCOME_PROMO_COINS)
    const checkin = await walletStore.claimDailyCheckin(aliceId)
    expect(checkin.claimed).toBe(true)
    const promo = await walletStore.redeemPromoCode(aliceId, promoCode)
    expect(promo.status).toBe('redeemed')

    const aliceVoice = await voiceStore.create({
      voiceId: aliceVoiceId,
      userId: aliceId,
      name: 'Alice Voice',
      status: 'processing',
      consentConfirmed: true,
    })
    expect(aliceVoice.status).toBe('processing')
    const readyVoice = await voiceStore.updateStatus(aliceId, aliceVoiceId, 'ready')
    expect(readyVoice?.status).toBe('ready')

    await dmStore.appendTurn({
      turnId: aliceDmTurnId,
      roomCode: roomA,
      playerId: aliceId,
      sceneId: 'classroom-r301',
      targetCharacterId: 'captain-joke',
      playerMessage: 'ความลับของอลิซ',
      npcReply: 'รับทราบครับ!',
      unlockedCardTitle: null,
      suspicionDelta: 5,
      gossipLeakLine: null,
    })

    // Seed a match, match_player, and ending_unlock for Alice inside user scope
    const matchId = await withUserScope(rlsPool, aliceId, async (client) => {
      const m = await client.query<{ id: string }>(
        `INSERT INTO matches (room_code, stage_id, mode, host_user_id, winner_name, winner_score, player_count)
         VALUES ($1, 'classroom-r301', 'party', $2, 'Alice', 850, 3)
         RETURNING id`,
        [roomA, aliceId],
      )
      const id = m.rows[0]?.id
      if (!id) throw new Error('expected match id')
      await client.query(
        `INSERT INTO match_players (match_id, player_id, display_name, role, seat, final_score, rank)
         VALUES ($1, $2, 'Alice', 'defendant', 1, 850, 1)`,
        [id, aliceId],
      )
      await client.query(
        `INSERT INTO ending_unlocks (user_id, stage_id, ending_key, match_id)
         VALUES ($1, 'classroom-r301', 'ending-legend', $2)`,
        [aliceId, id],
      )
      return id
    })

    // 2. FAIL-CLOSED: Unscoped SELECT * (no set_config) returns 0 rows on EVERY protected table
    //    Also proves Pool(max: 1) never leaked Alice's app.current_user_id after COMMIT!
    const leakedSetting = await rlsPool.query<{ v: string }>(
      "SELECT current_setting('app.current_user_id', true) AS v",
    )
    expect(leakedSetting.rows[0]?.v ?? '').toBe('')
    for (const table of PROTECTED_TABLES) {
      const res = await rlsPool.query(`SELECT * FROM ${table}`)
      expect(res.rows).toEqual([])
    }

    // 3. CROSS-USER READ ISOLATION WITHOUT WHERE: Bob sees ZERO of Alice's rows
    await withUserScope(rlsPool, bobId, async (client) => {
      expect((await client.query('SELECT * FROM wallet_accounts')).rows).toEqual([])
      expect((await client.query('SELECT * FROM wallet_ledger')).rows).toEqual([])
      expect((await client.query('SELECT * FROM promo_redemptions')).rows).toEqual([])
      expect((await client.query('SELECT * FROM cloned_voices')).rows).toEqual([])
      expect((await client.query('SELECT * FROM matches')).rows).toEqual([])
      expect((await client.query('SELECT * FROM match_players')).rows).toEqual([])
      expect((await client.query('SELECT * FROM ending_unlocks')).rows).toEqual([])
    })

    // 4. CROSS-USER WRITE / SPOOFING REJECTION (PostgreSQL error code 42501)
    await expect(
      withUserScope(rlsPool, bobId, async (client) => {
        await client.query(
          `INSERT INTO cloned_voices (voice_id, user_id, name, status, consent_confirmed)
           VALUES ($1, $2, 'Spoofed', 'ready', true)`,
          [bobVoiceId, aliceId],
        )
      }),
    ).rejects.toMatchObject({ code: '42501' })

    // Verify rolled-back error transaction did NOT leak Bob's GUC on Pool(max: 1)
    const afterErrorSetting = await rlsPool.query<{ v: string }>(
      "SELECT current_setting('app.current_user_id', true) AS v",
    )
    expect(afterErrorSetting.rows[0]?.v ?? '').toBe('')

    // Cross-user UPDATE / DELETE silently affects 0 rows
    expect(await voiceStore.updateStatus(bobId, aliceVoiceId, 'failed')).toBeNull()
    expect(await voiceStore.delete(bobId, aliceVoiceId)).toBe(false)

    // 5. CROSS-ROOM & CROSS-PLAYER DM ISOLATION
    await withDmScope(rlsPool, roomA, bobId, async (client) => {
      expect((await client.query('SELECT * FROM dm_messages')).rows).toEqual([])
    })
    await withDmScope(rlsPool, roomB, aliceId, async (client) => {
      expect((await client.query('SELECT * FROM dm_messages')).rows).toEqual([])
    })
    const aliceHistory = await dmStore.getHistory({
      roomCode: roomA,
      playerId: aliceId,
      sceneId: 'classroom-r301',
    })
    expect(aliceHistory.threads).toHaveLength(1)
    expect(aliceHistory.threads[0]?.messages[0]?.text).toBe('ความลับของอลิซ')

    // 6. Match scope lookup works for authorized matchId and isolates other matchIds
    await withMatchScope(rlsPool, { matchId }, async (client) => {
      expect((await client.query('SELECT id FROM matches')).rows).toHaveLength(1)
      expect((await client.query('SELECT player_id FROM match_players')).rows).toHaveLength(1)
    })
    await withMatchScope(rlsPool, { matchId: randomUUID() }, async (client) => {
      expect((await client.query('SELECT id FROM matches')).rows).toEqual([])
      expect((await client.query('SELECT player_id FROM match_players')).rows).toEqual([])
    })

    // 7. Alice still owns & can delete her own voice cleanly
    expect(await voiceStore.getByUserAndId(aliceId, aliceVoiceId)).not.toBeNull()
    expect(await voiceStore.delete(aliceId, aliceVoiceId)).toBe(true)
  })

  test('blocks delete-and-resignup free-grant farming across Gmail dot/+aliases without storing raw email', async () => {
    const grantSecret = `grant-secret-${runId}`
    const walletStore = new PostgresWalletStore(rlsPool, { grantSecret })
    const user1 = `farm1-${runId}`
    const user2 = `farm2-${runId}`
    const email1 = `farmer.${runId}@gmail.com`
    const email2 = `farmer${runId}+alt@gmail.com`

    try {
      await adminPool.query(
        `INSERT INTO "user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
         VALUES ($1, 'Farmer 1', $2, true, NOW(), NOW())`,
        [user1, email1],
      )
      const w1 = await walletStore.getOrInitWallet(user1)
      expect(w1.promoBalance).toBe(WELCOME_PROMO_COINS)
      expect(w1.aiTrialBalance).toBe(20)
      expect(w1.firstTopupAvailable).toBe(true)

      await deleteAllUserAccountData(rlsPool, user1, grantSecret)

      // Re-signing up with Gmail dot/plus alias gets 0 welcome promo, 0 AI trial, and no first-topup x2!
      await adminPool.query(
        `INSERT INTO "user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
         VALUES ($1, 'Farmer 2', $2, true, NOW(), NOW())`,
        [user2, email2],
      )
      const w2 = await walletStore.getOrInitWallet(user2)
      expect(w2.promoBalance).toBe(0)
      expect(w2.aiTrialBalance).toBe(0)
      expect(w2.firstTopupAvailable).toBe(false)
    } finally {
      await deleteAllUserAccountData(adminPool, user1, grantSecret).catch(() => {})
      await deleteAllUserAccountData(adminPool, user2, grantSecret).catch(() => {})
      await adminPool
        .query('DELETE FROM claimed_free_grants WHERE email_hash = $1', [
          hashNormalizedMailbox(email1, grantSecret),
        ])
        .catch(() => {})
    }
  })
})
