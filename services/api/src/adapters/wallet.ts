import type { Pool, PoolClient } from 'pg'
import {
  AI_TRIAL_COINS,
  applyPromoGrant,
  buildWalletVipView,
  COIN_COSTS,
  type CoinGift,
  type CreditCoinsInput,
  computeVipLevel,
  DAILY_CHECKIN_COINS,
  DAY7_STREAK_BONUS_COINS,
  type DailyCheckinResult,
  DEFAULT_PROMO_CODES,
  getBangkokDateKey,
  getPreviousBangkokDateKey,
  getVipTier,
  hashNormalizedMailbox,
  holdFor,
  isAnonymousWalletUser,
  LOST_HOLD_MS,
  PASS_DAILY_BONUS_COINS,
  type PassDailyClaimResult,
  PROMO_COINS_TTL_DAYS,
  type RedeemPromoResult,
  type SpendCoinsInput,
  type SpendCoinsResult,
  usedOf,
  VIP_ACTIVE_DAYS,
  VIP_RENEW_MIN_POINTS,
  type WalletLedgerEntry,
  type WalletSnapshot,
  type WalletStore,
  WELCOME_PROMO_COINS,
} from '../domain/billing.ts'
import { normalizePromoCode } from '../domain/storyFormat.ts'
import { isTableRlsForced, withUserScope } from './postgres.ts'

interface AccountRow {
  user_id: string
  paid_balance: number
  promo_balance: number
  ai_trial_balance: number
  promo_expires_at: Date | null
  first_topup_claimed: boolean
  last_checkin_date: string | null
  checkin_streak: number
  pass_active_until: Date | null
  creator_active_until: Date | null
  last_pass_daily_date: string | null
  lifetime_vip_points: number
  vip_level: number
  vip_active_until: Date | null
  free_voice_clones_remaining: number
}

interface LedgerRow {
  id: string
  delta_paid: number
  delta_promo: number
  delta_ai_trial: number
  reason: string
  ref_id: string | null
  created_at: Date
}

interface HoldRow {
  id: string
  delta_paid: number
  delta_ai_trial: number
}
const HOLDS = `SELECT id, delta_paid, delta_ai_trial FROM wallet_ledger
  WHERE user_id = $1 AND reason = 'story_chat_hold'`

export const WALLET_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS wallet_accounts (
  user_id TEXT PRIMARY KEY,
  paid_balance INTEGER NOT NULL DEFAULT 0 CHECK (paid_balance >= 0),
  promo_balance INTEGER NOT NULL DEFAULT 0 CHECK (promo_balance >= 0),
  promo_expires_at TIMESTAMPTZ,
  first_topup_claimed BOOLEAN NOT NULL DEFAULT FALSE,
  last_checkin_date TEXT,
  checkin_streak INTEGER NOT NULL DEFAULT 0,
  pass_active_until TIMESTAMPTZ,
  last_pass_daily_date TEXT,
  lifetime_vip_points INTEGER NOT NULL DEFAULT 0 CHECK (lifetime_vip_points >= 0),
  vip_level INTEGER NOT NULL DEFAULT 0 CHECK (vip_level >= 0 AND vip_level <= 6),
  vip_active_until TIMESTAMPTZ,
  free_voice_clones_remaining INTEGER NOT NULL DEFAULT 0 CHECK (free_voice_clones_remaining >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE wallet_accounts ADD COLUMN IF NOT EXISTS last_pass_daily_date TEXT;
ALTER TABLE wallet_accounts ADD COLUMN IF NOT EXISTS creator_active_until TIMESTAMPTZ;
ALTER TABLE wallet_accounts ADD COLUMN IF NOT EXISTS ai_trial_balance INTEGER NOT NULL DEFAULT 20 CHECK (ai_trial_balance >= 0);
ALTER TABLE wallet_accounts ADD COLUMN IF NOT EXISTS lifetime_vip_points INTEGER NOT NULL DEFAULT 0;
ALTER TABLE wallet_accounts ADD COLUMN IF NOT EXISTS vip_level INTEGER NOT NULL DEFAULT 0;
ALTER TABLE wallet_accounts ADD COLUMN IF NOT EXISTS vip_active_until TIMESTAMPTZ;
ALTER TABLE wallet_accounts ADD COLUMN IF NOT EXISTS free_voice_clones_remaining INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS wallet_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES wallet_accounts(user_id) ON DELETE CASCADE,
  delta_paid INTEGER NOT NULL DEFAULT 0,
  delta_promo INTEGER NOT NULL DEFAULT 0,
  reason TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  ref_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE wallet_ledger ADD COLUMN IF NOT EXISTS delta_ai_trial INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS wallet_ledger_user_created_idx
  ON wallet_ledger (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS promo_codes (
  code TEXT PRIMARY KEY,
  coins INTEGER NOT NULL CHECK (coins > 0),
  max_redemptions INTEGER NOT NULL CHECK (max_redemptions > 0),
  redemptions_count INTEGER NOT NULL DEFAULT 0 CHECK (redemptions_count >= 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS promo_redemptions (
  code TEXT NOT NULL REFERENCES promo_codes(code) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES wallet_accounts(user_id) ON DELETE CASCADE,
  redeemed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (code, user_id)
);

ALTER TABLE wallet_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE wallet_accounts FORCE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'wallet_accounts' AND policyname = 'wallet_accounts_user_isolation'
  ) THEN
    CREATE POLICY wallet_accounts_user_isolation ON wallet_accounts
      FOR ALL
      USING (user_id = NULLIF(current_setting('app.current_user_id', true), ''))
      WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), ''));
  END IF;
END $$;

ALTER TABLE wallet_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE wallet_ledger FORCE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'wallet_ledger' AND policyname = 'wallet_ledger_user_isolation'
  ) THEN
    CREATE POLICY wallet_ledger_user_isolation ON wallet_ledger
      FOR ALL
      USING (user_id = NULLIF(current_setting('app.current_user_id', true), ''))
      WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), ''));
  END IF;
END $$;

ALTER TABLE promo_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE promo_redemptions FORCE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'promo_redemptions' AND policyname = 'promo_redemptions_user_isolation'
  ) THEN
    CREATE POLICY promo_redemptions_user_isolation ON promo_redemptions
      FOR ALL
      USING (user_id = NULLIF(current_setting('app.current_user_id', true), ''))
      WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), ''));
  END IF;
END $$;
`

export class PostgresWalletStore implements WalletStore {
  private readonly pool: Pool
  private readonly grantSecret: string | undefined
  private schemaReady: Promise<void> | null = null

  constructor(pool: Pool, opts?: { grantSecret?: string | undefined }) {
    this.pool = pool
    this.grantSecret = opts?.grantSecret
  }

  ensureSchema(): Promise<void> {
    if (process.env.NODE_ENV === 'production') {
      return Promise.resolve()
    }
    if (!this.schemaReady) {
      this.schemaReady = (async () => {
        // Skip owner-only DDL when migration 002 has already hardened the schema (supports least-privilege roles)
        const alreadyHardened = await isTableRlsForced(this.pool, 'wallet_accounts').catch(
          () => false,
        )
        if (!alreadyHardened) {
          await this.pool.query(WALLET_SCHEMA_SQL)
        }
        for (const p of DEFAULT_PROMO_CODES) {
          await this.pool.query(
            `INSERT INTO promo_codes (code, coins, max_redemptions)
             VALUES ($1, $2, $3)
             ON CONFLICT (code) DO NOTHING`,
            [p.code, p.coins, p.maxRedemptions],
          )
        }
      })().catch((err) => {
        this.schemaReady = null
        throw err
      })
    }
    return this.schemaReady
  }

  /**
   * Checks whether this user's normalized email hash already claimed one-time free grants in an
   * earlier account (prevents delete-and-resignup coin farming without storing raw email PII).
   */
  private async claimFreeGrantByEmail(client: PoolClient, userId: string): Promise<boolean> {
    if (!this.grantSecret) return true
    const hasTables = await client
      .query<{ u: string | null; g: string | null }>(
        `SELECT to_regclass('public."user"') AS u, to_regclass('public.claimed_free_grants') AS g`,
      )
      .catch(() => null)
    if (!hasTables?.rows[0]?.u || !hasTables.rows[0].g) return true
    const userRes = await client
      .query<{ email: string }>('SELECT email FROM "user" WHERE id = $1 LIMIT 1', [userId])
      .catch(() => null)
    const email = userRes?.rows[0]?.email
    if (!email) return true
    const emailHash = hashNormalizedMailbox(email, this.grantSecret)
    const claimed = await client
      .query(
        `INSERT INTO claimed_free_grants (email_hash) VALUES ($1) ON CONFLICT (email_hash) DO NOTHING RETURNING email_hash`,
        [emailHash],
      )
      .catch(() => null)
    // Fail-open only if the table/permission isn't present; if row already existed, rowCount === 0 -> deny free grants!
    if (!claimed) return true
    return Boolean(claimed.rowCount && claimed.rowCount > 0)
  }

  private async ensureLockedAccount(
    client: PoolClient,
    userId: string,
    now: Date,
  ): Promise<AccountRow> {
    const existingRes = await client.query<AccountRow>(
      `SELECT user_id, paid_balance, promo_balance, promo_expires_at,
              first_topup_claimed, last_checkin_date, checkin_streak, pass_active_until,
              last_pass_daily_date, lifetime_vip_points, vip_level, vip_active_until,
              free_voice_clones_remaining, ai_trial_balance, creator_active_until
       FROM wallet_accounts
       WHERE user_id = $1
       FOR UPDATE`,
      [userId],
    )
    let row = existingRes.rows[0]
    if (!row) {
      const isAnon = isAnonymousWalletUser(userId)
      const allowFreeGrants = !isAnon && (await this.claimFreeGrantByEmail(client, userId))
      const initialPromo = allowFreeGrants ? WELCOME_PROMO_COINS : 0
      const initialTrial = allowFreeGrants ? AI_TRIAL_COINS : 0
      const firstTopupClaimed = !isAnon && !allowFreeGrants
      const expiresAt =
        initialPromo > 0 ? new Date(now.getTime() + PROMO_COINS_TTL_DAYS * 86_400_000) : null
      const inserted = await client.query<{ user_id: string }>(
        `INSERT INTO wallet_accounts (user_id, paid_balance, promo_balance, ai_trial_balance, promo_expires_at, first_topup_claimed, updated_at)
         VALUES ($1, 0, $2, $3, $4, $5, $6)
         ON CONFLICT (user_id) DO NOTHING
         RETURNING user_id`,
        [userId, initialPromo, initialTrial, expiresAt, firstTopupClaimed, now],
      )
      if (inserted.rowCount && inserted.rowCount > 0 && initialPromo > 0) {
        await client.query(
          `INSERT INTO wallet_ledger (user_id, delta_paid, delta_promo, reason, idempotency_key, ref_id, created_at)
           VALUES ($1, 0, $2, 'welcome_trial', $3, NULL, $4)
           ON CONFLICT (idempotency_key) DO NOTHING`,
          [userId, initialPromo, `welcome:${userId}`, now],
        )
      }
      const res = await client.query<AccountRow>(
        `SELECT user_id, paid_balance, promo_balance, promo_expires_at,
                first_topup_claimed, last_checkin_date, checkin_streak, pass_active_until,
                last_pass_daily_date, lifetime_vip_points, vip_level, vip_active_until,
                free_voice_clones_remaining, ai_trial_balance, creator_active_until
         FROM wallet_accounts
         WHERE user_id = $1
         FOR UPDATE`,
        [userId],
      )
      row = res.rows[0]
    }
    if (!row) throw new Error(`Failed locking wallet account for ${userId}`)

    if (row.promo_balance > 0 && row.promo_expires_at && row.promo_expires_at <= now) {
      await client.query(
        `UPDATE wallet_accounts
         SET promo_balance = 0, promo_expires_at = NULL, updated_at = $2
         WHERE user_id = $1`,
        [userId, now],
      )
      row.promo_balance = 0
      row.promo_expires_at = null
    }
    const lost = await client.query<HoldRow>(`${HOLDS} AND created_at < $2`, [
      userId,
      new Date(now.getTime() - LOST_HOLD_MS),
    ])
    for (const hold of lost.rows) await this.settleHold(client, row, hold, 0)
    return row
  }

  /** Turns a hold into what was really used, and puts the rest back where it came from. */
  private async settleHold(
    client: PoolClient,
    row: AccountRow,
    hold: HoldRow,
    used: number,
    spentOn = 'story_chat',
  ) {
    const held = { trial: -hold.delta_ai_trial, paid: -hold.delta_paid }
    const spent = usedOf(held, used)
    row.ai_trial_balance += held.trial - spent.trial
    row.paid_balance += held.paid - spent.paid
    await client.query(
      `UPDATE wallet_ledger SET reason = $4, delta_paid = $2, delta_ai_trial = $3 WHERE id = $1`,
      [hold.id, -spent.paid, -spent.trial, spentOn],
    )
    await this.saveAiBalances(client, row)
  }

  private saveAiBalances(client: PoolClient, row: AccountRow) {
    return client.query(
      'UPDATE wallet_accounts SET paid_balance = $2, ai_trial_balance = $3, updated_at = NOW() WHERE user_id = $1',
      [row.user_id, row.paid_balance, row.ai_trial_balance],
    )
  }

  async holdAiCoins(userId: string, key: string, most: number, now = new Date()): Promise<number> {
    return this.withUserTx(userId, async (client) => {
      const row = await this.ensureLockedAccount(client, userId, now)
      const hold = holdFor(
        { aiTrialBalance: row.ai_trial_balance, paidBalance: row.paid_balance },
        most,
      )
      if (hold.trial + hold.paid === 0) return 0
      row.ai_trial_balance -= hold.trial
      row.paid_balance -= hold.paid
      await client.query(
        `INSERT INTO wallet_ledger (user_id, delta_paid, delta_ai_trial, reason, idempotency_key, created_at)
         VALUES ($1, $2, $3, 'story_chat_hold', $4, $5)`,
        [userId, -hold.paid, -hold.trial, key, now],
      )
      await this.saveAiBalances(client, row)
      return hold.trial + hold.paid
    })
  }

  async settleAiCoins(
    userId: string,
    key: string,
    used: number,
    spentOn: 'story_chat' | 'picture' | 'clip' = 'story_chat',
    now = new Date(),
  ): Promise<void> {
    await this.withUserTx(userId, async (client) => {
      const row = await this.ensureLockedAccount(client, userId, now)
      const { rows } = await client.query<HoldRow>(`${HOLDS} AND idempotency_key = $2`, [
        userId,
        key,
      ])
      if (rows[0]) await this.settleHold(client, row, rows[0], used, spentOn)
    })
  }

  async giveCoins(gift: CoinGift, now = new Date()): Promise<{ paidBalance: number } | null> {
    const { from, to, key, price, arrives, refId } = gift
    return this.withUserTx(from, async (client) => {
      const actAs = (user: string) =>
        client.query("SELECT set_config('app.current_user_id',$1,true)", [user])
      const lock = async (user: string) => {
        await actAs(user)
        return this.ensureLockedAccount(client, user, now)
      }
      // Always in the same order, so two people giving to each other cannot block one another.
      const [first, second] = from < to ? [from, to] : [to, from]
      const locked = { [first]: await lock(first), [second]: await lock(second) }
      const [giver, creator] = [locked[from], locked[to]]
      if (!giver || !creator) throw new Error('a present needs two wallets')
      const move = async (row: AccountRow, delta: number, reason: string) => {
        await actAs(row.user_id)
        await client.query(
          `INSERT INTO wallet_ledger (user_id, delta_paid, reason, idempotency_key, ref_id, created_at)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [row.user_id, delta, reason, `${reason}:${from}:${key}`, refId, now],
        )
        row.paid_balance += delta
        await this.saveAiBalances(client, row)
      }
      await actAs(from)
      const given = await client.query('SELECT 1 FROM wallet_ledger WHERE idempotency_key = $1', [
        `gift_sent:${from}:${key}`,
      ])
      if (given.rowCount) return { paidBalance: giver.paid_balance }
      if (giver.paid_balance < price) return null
      await move(giver, -price, 'gift_sent')
      await move(creator, arrives, 'gift_received')
      return { paidBalance: giver.paid_balance }
    })
  }

  private async buildSnapshot(
    client: PoolClient,
    row: AccountRow,
    now: Date,
  ): Promise<WalletSnapshot> {
    const ledgerRes = await client.query<LedgerRow>(
      `SELECT id, delta_paid, delta_promo, delta_ai_trial, reason, ref_id, created_at
       FROM wallet_ledger
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 12`,
      [row.user_id],
    )
    const recentLedger: WalletLedgerEntry[] = ledgerRes.rows.map((r) => ({
      id: r.id,
      deltaPaid: r.delta_paid,
      deltaPromo: r.delta_promo,
      deltaAiTrial: r.delta_ai_trial,
      reason: r.reason,
      refId: r.ref_id,
      createdAt: r.created_at.toISOString(),
    }))
    const today = getBangkokDateKey(now)
    const total = row.paid_balance + row.promo_balance
    return {
      userId: row.user_id,
      paidBalance: row.paid_balance,
      promoBalance: row.promo_balance,
      totalBalance: total,
      aiTrialBalance: row.ai_trial_balance,
      liveMinutesRemaining: Math.floor(total / COIN_COSTS.liveVoicePerMin),
      promoExpiresAt: row.promo_expires_at ? row.promo_expires_at.toISOString() : null,
      canClaimDaily: row.last_checkin_date !== today,
      checkinStreak: row.checkin_streak,
      firstTopupAvailable: !row.first_topup_claimed,
      passActiveUntil:
        row.pass_active_until && row.pass_active_until > now
          ? row.pass_active_until.toISOString()
          : null,
      creatorActiveUntil:
        row.creator_active_until && row.creator_active_until > now
          ? row.creator_active_until.toISOString()
          : null,
      vip: buildWalletVipView({
        vipLevel: row.vip_level,
        lifetimeVipPoints: row.lifetime_vip_points,
        vipActiveUntilMs: row.vip_active_until ? row.vip_active_until.getTime() : null,
        passActiveUntilMs: row.pass_active_until ? row.pass_active_until.getTime() : null,
        lastPassDailyDate: row.last_pass_daily_date,
        freeVoiceClonesRemaining: row.free_voice_clones_remaining,
        now,
      }),
      recentLedger,
    }
  }

  private async withUserTx<T>(userId: string, fn: (client: PoolClient) => Promise<T>): Promise<T> {
    await this.ensureSchema()
    return withUserScope(this.pool, userId, fn)
  }

  async getOrInitWallet(userId: string, now = new Date()): Promise<WalletSnapshot> {
    return this.withUserTx(userId, async (client) => {
      const row = await this.ensureLockedAccount(client, userId, now)
      return this.buildSnapshot(client, row, now)
    })
  }

  async claimDailyCheckin(userId: string, now = new Date()): Promise<DailyCheckinResult> {
    return this.withUserTx(userId, async (client) => {
      const row = await this.ensureLockedAccount(client, userId, now)
      const today = getBangkokDateKey(now)
      const yesterday = getPreviousBangkokDateKey(now)
      const idemKey = `daily:${userId}:${today}`

      if (row.last_checkin_date === today) {
        return {
          claimed: false,
          coinsAwarded: 0,
          streak: row.checkin_streak,
          isDay7Bonus: false,
          wallet: await this.buildSnapshot(client, row, now),
        }
      }

      const nextStreak = row.last_checkin_date === yesterday ? (row.checkin_streak % 7) + 1 : 1
      const isDay7Bonus = nextStreak === 7
      const baseAward = DAILY_CHECKIN_COINS + (isDay7Bonus ? DAY7_STREAK_BONUS_COINS : 0)
      const vipView = buildWalletVipView({
        vipLevel: row.vip_level,
        lifetimeVipPoints: row.lifetime_vip_points,
        vipActiveUntilMs: row.vip_active_until ? row.vip_active_until.getTime() : null,
        passActiveUntilMs: row.pass_active_until ? row.pass_active_until.getTime() : null,
        lastPassDailyDate: row.last_pass_daily_date,
        freeVoiceClonesRemaining: row.free_voice_clones_remaining,
        now,
      })
      const award = Math.round(baseAward * (1 + vipView.perks.checkinBonusPct / 100))
      const grant = applyPromoGrant({
        currentPromo: row.promo_balance,
        currentExpiresAtMs: row.promo_expires_at ? row.promo_expires_at.getTime() : null,
        grant: award,
        nowMs: now.getTime(),
      })

      const ins = await client.query(
        `INSERT INTO wallet_ledger (user_id, delta_paid, delta_promo, reason, idempotency_key, ref_id, created_at)
         VALUES ($1, 0, $2, $3, $4, $5, $6)
         ON CONFLICT (idempotency_key) DO NOTHING
         RETURNING id`,
        [
          userId,
          grant.actualAward,
          isDay7Bonus ? 'daily_checkin_day7' : 'daily_checkin',
          idemKey,
          today,
          now,
        ],
      )
      if (!ins.rowCount) {
        return {
          claimed: false,
          coinsAwarded: 0,
          streak: row.checkin_streak,
          isDay7Bonus: false,
          wallet: await this.buildSnapshot(client, row, now),
        }
      }

      const nextExp = grant.nextExpiresAtMs ? new Date(grant.nextExpiresAtMs) : null
      row.promo_balance = grant.nextPromo
      row.promo_expires_at = nextExp
      row.last_checkin_date = today
      row.checkin_streak = nextStreak
      await client.query(
        `UPDATE wallet_accounts
         SET promo_balance = $2, promo_expires_at = $3, last_checkin_date = $4, checkin_streak = $5, updated_at = $6
         WHERE user_id = $1`,
        [userId, row.promo_balance, nextExp, today, nextStreak, now],
      )
      return {
        claimed: true,
        coinsAwarded: grant.actualAward,
        streak: nextStreak,
        isDay7Bonus,
        wallet: await this.buildSnapshot(client, row, now),
      }
    })
  }

  async claimPassDaily(userId: string, now = new Date()): Promise<PassDailyClaimResult> {
    return this.withUserTx(userId, async (client) => {
      const row = await this.ensureLockedAccount(client, userId, now)
      const today = getBangkokDateKey(now)
      const passActive = Boolean(row.pass_active_until && row.pass_active_until > now)
      if (!passActive || row.last_pass_daily_date === today) {
        return {
          claimed: false,
          coinsAwarded: 0,
          wallet: await this.buildSnapshot(client, row, now),
        }
      }
      const ins = await client.query(
        `INSERT INTO wallet_ledger (user_id, delta_paid, delta_promo, reason, idempotency_key, ref_id, created_at)
         VALUES ($1, $2, 0, 'pass_daily_bonus', $3, $4, $5)
         ON CONFLICT (idempotency_key) DO NOTHING
         RETURNING id`,
        [userId, PASS_DAILY_BONUS_COINS, `pass_daily:${userId}:${today}`, today, now],
      )
      if (!ins.rowCount) {
        return {
          claimed: false,
          coinsAwarded: 0,
          wallet: await this.buildSnapshot(client, row, now),
        }
      }
      row.paid_balance += PASS_DAILY_BONUS_COINS
      row.last_pass_daily_date = today
      await client.query(
        `UPDATE wallet_accounts
         SET paid_balance = $2, last_pass_daily_date = $3, updated_at = $4
         WHERE user_id = $1`,
        [userId, row.paid_balance, today, now],
      )
      return {
        claimed: true,
        coinsAwarded: PASS_DAILY_BONUS_COINS,
        wallet: await this.buildSnapshot(client, row, now),
      }
    })
  }

  async consumeFreeVoiceCloneSlot(
    userId: string,
    now = new Date(),
  ): Promise<{ ok: boolean; wallet: WalletSnapshot }> {
    return this.withUserTx(userId, async (client) => {
      const row = await this.ensureLockedAccount(client, userId, now)
      if (row.free_voice_clones_remaining <= 0) {
        return { ok: false, wallet: await this.buildSnapshot(client, row, now) }
      }
      row.free_voice_clones_remaining -= 1
      await client.query(
        `UPDATE wallet_accounts SET free_voice_clones_remaining = $2, updated_at = $3 WHERE user_id = $1`,
        [userId, row.free_voice_clones_remaining, now],
      )
      return { ok: true, wallet: await this.buildSnapshot(client, row, now) }
    })
  }

  async restoreFreeVoiceCloneSlot(userId: string, now = new Date()): Promise<WalletSnapshot> {
    return this.withUserTx(userId, async (client) => {
      const row = await this.ensureLockedAccount(client, userId, now)
      row.free_voice_clones_remaining += 1
      await client.query(
        `UPDATE wallet_accounts SET free_voice_clones_remaining = $2, updated_at = $3 WHERE user_id = $1`,
        [userId, row.free_voice_clones_remaining, now],
      )
      return this.buildSnapshot(client, row, now)
    })
  }

  async spendCoins(input: SpendCoinsInput, now = new Date()): Promise<SpendCoinsResult> {
    return this.withUserTx(input.userId, async (client) => {
      const row = await this.ensureLockedAccount(client, input.userId, now)
      const existing = await client.query(
        'SELECT id FROM wallet_ledger WHERE idempotency_key = $1',
        [input.idempotencyKey],
      )
      if (existing.rowCount && existing.rowCount > 0) {
        return {
          ok: true,
          alreadyProcessed: true,
          spentPaid: 0,
          spentPromo: 0,
          wallet: await this.buildSnapshot(client, row, now),
        }
      }

      const amount = Math.max(0, Math.floor(input.amount))
      if (row.paid_balance + row.promo_balance < amount) {
        return {
          ok: false,
          alreadyProcessed: false,
          spentPaid: 0,
          spentPromo: 0,
          wallet: await this.buildSnapshot(client, row, now),
        }
      }

      const fromPromo = Math.min(row.promo_balance, amount)
      const fromPaid = amount - fromPromo
      row.promo_balance -= fromPromo
      row.paid_balance -= fromPaid
      if (row.promo_balance === 0) row.promo_expires_at = null

      await client.query(
        `INSERT INTO wallet_ledger (user_id, delta_paid, delta_promo, reason, idempotency_key, ref_id, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          input.userId,
          -fromPaid,
          -fromPromo,
          input.reason,
          input.idempotencyKey,
          input.refId ?? null,
          now,
        ],
      )
      await client.query(
        `UPDATE wallet_accounts
         SET paid_balance = $2, promo_balance = $3, promo_expires_at = $4, updated_at = $5
         WHERE user_id = $1`,
        [input.userId, row.paid_balance, row.promo_balance, row.promo_expires_at, now],
      )

      return {
        ok: true,
        alreadyProcessed: false,
        spentPaid: fromPaid,
        spentPromo: fromPromo,
        wallet: await this.buildSnapshot(client, row, now),
      }
    })
  }

  async creditCoins(
    input: CreditCoinsInput,
    now = new Date(),
  ): Promise<{ applied: boolean; wallet: WalletSnapshot }> {
    return this.withUserTx(input.userId, async (client) => {
      const row = await this.ensureLockedAccount(client, input.userId, now)
      const rawPaidDelta = Math.max(0, Math.floor(input.paidDelta ?? 0))
      const paidDelta =
        input.markFirstTopupClaimed &&
        row.first_topup_claimed &&
        input.firstTopupBaseCoins !== undefined
          ? Math.min(rawPaidDelta, Math.max(0, Math.floor(input.firstTopupBaseCoins)))
          : rawPaidDelta
      const promoDelta = Math.max(0, Math.floor(input.promoDelta ?? 0))
      const grant = applyPromoGrant({
        currentPromo: row.promo_balance,
        currentExpiresAtMs: row.promo_expires_at ? row.promo_expires_at.getTime() : null,
        grant: promoDelta,
        nowMs: now.getTime(),
        ...(input.promoTtlDays !== undefined && { ttlDays: input.promoTtlDays }),
        bypassCap: Boolean(input.isRefund),
      })
      const ins = await client.query(
        `INSERT INTO wallet_ledger (user_id, delta_paid, delta_promo, reason, idempotency_key, ref_id, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (idempotency_key) DO NOTHING
         RETURNING id`,
        [
          input.userId,
          paidDelta,
          grant.actualAward,
          input.reason,
          input.idempotencyKey,
          input.refId ?? null,
          now,
        ],
      )
      if (!ins.rowCount) {
        return { applied: false, wallet: await this.buildSnapshot(client, row, now) }
      }

      row.paid_balance += paidDelta
      if (promoDelta > 0) {
        row.promo_balance = grant.nextPromo
        row.promo_expires_at = grant.nextExpiresAtMs ? new Date(grant.nextExpiresAtMs) : null
      }
      if (input.markFirstTopupClaimed) {
        row.first_topup_claimed = true
      }
      if (input.extendPassDays && input.extendPassDays > 0) {
        const baseMs = Math.max(now.getTime(), row.pass_active_until?.getTime() ?? 0)
        row.pass_active_until = new Date(baseMs + input.extendPassDays * 86_400_000)
      }
      if (input.extendCreatorDays) {
        const baseMs = Math.max(now.getTime(), row.creator_active_until?.getTime() ?? 0)
        row.creator_active_until = new Date(baseMs + input.extendCreatorDays * 86_400_000)
      }

      const vipDelta = Math.max(0, Math.floor(input.vipPointsDelta ?? 0))
      if (vipDelta > 0) {
        const prevLevel = row.vip_level
        row.lifetime_vip_points += vipDelta
        const nextLevel = computeVipLevel(row.lifetime_vip_points)
        row.vip_level = nextLevel

        if (vipDelta >= VIP_RENEW_MIN_POINTS && nextLevel > 0) {
          const baseActiveMs = Math.max(now.getTime(), row.vip_active_until?.getTime() ?? 0)
          row.vip_active_until = new Date(baseActiveMs + VIP_ACTIVE_DAYS * 86_400_000)
        }

        for (let lvl = prevLevel + 1; lvl <= nextLevel; lvl++) {
          const tier = getVipTier(lvl)
          if (tier.freeCloneGrant > 0) {
            row.free_voice_clones_remaining += tier.freeCloneGrant
          }
          if (tier.rankUpBonusCoins > 0) {
            const rankIns = await client.query(
              `INSERT INTO wallet_ledger (user_id, delta_paid, delta_promo, reason, idempotency_key, ref_id, created_at)
               VALUES ($1, $2, 0, $3, $4, $5, $6)
               ON CONFLICT (idempotency_key) DO NOTHING
               RETURNING id`,
              [
                input.userId,
                tier.rankUpBonusCoins,
                `vip_rank_up:lv${lvl}`,
                `vip_rank_up:${input.userId}:lv${lvl}`,
                `lv${lvl}`,
                now,
              ],
            )
            if (rankIns.rowCount && rankIns.rowCount > 0) {
              row.paid_balance += tier.rankUpBonusCoins
            }
          }
        }
      }

      await client.query(
        `UPDATE wallet_accounts
         SET paid_balance = $2,
             promo_balance = $3,
             promo_expires_at = $4,
             first_topup_claimed = $5,
             pass_active_until = $6,
             lifetime_vip_points = $7,
             vip_level = $8,
             vip_active_until = $9,
             free_voice_clones_remaining = $10,
             updated_at = $11,
             creator_active_until = $12
         WHERE user_id = $1`,
        [
          input.userId,
          row.paid_balance,
          row.promo_balance,
          row.promo_expires_at,
          row.first_topup_claimed,
          row.pass_active_until,
          row.lifetime_vip_points,
          row.vip_level,
          row.vip_active_until,
          row.free_voice_clones_remaining,
          now,
          row.creator_active_until,
        ],
      )

      return { applied: true, wallet: await this.buildSnapshot(client, row, now) }
    })
  }

  async redeemPromoCode(
    userId: string,
    rawCode: string,
    now = new Date(),
  ): Promise<RedeemPromoResult> {
    const code = normalizePromoCode(rawCode)
    if (!code) return { status: 'not_found', code: '', coinsAwarded: 0, wallet: null }

    return this.withUserTx(userId, async (client) => {
      const codeRes = await client.query<{
        code: string
        coins: number
        max_redemptions: number
        redemptions_count: number
        active: boolean
      }>(
        `SELECT code, coins, max_redemptions, redemptions_count, active
         FROM promo_codes
         WHERE code = $1
         FOR UPDATE`,
        [code],
      )
      const promo = codeRes.rows[0]
      if (!promo?.active) {
        return { status: 'not_found', code, coinsAwarded: 0, wallet: null }
      }

      const row = await this.ensureLockedAccount(client, userId, now)
      const prev = await client.query(
        'SELECT 1 FROM promo_redemptions WHERE code = $1 AND user_id = $2',
        [code, userId],
      )
      if (prev.rowCount && prev.rowCount > 0) {
        return {
          status: 'already_redeemed',
          code,
          coinsAwarded: 0,
          wallet: await this.buildSnapshot(client, row, now),
        }
      }
      if (promo.redemptions_count >= promo.max_redemptions) {
        return {
          status: 'exhausted',
          code,
          coinsAwarded: 0,
          wallet: await this.buildSnapshot(client, row, now),
        }
      }

      const grant = applyPromoGrant({
        currentPromo: row.promo_balance,
        currentExpiresAtMs: row.promo_expires_at ? row.promo_expires_at.getTime() : null,
        grant: promo.coins,
        nowMs: now.getTime(),
      })

      await client.query(
        'INSERT INTO promo_redemptions (code, user_id, redeemed_at) VALUES ($1, $2, $3)',
        [code, userId, now],
      )
      await client.query(
        'UPDATE promo_codes SET redemptions_count = redemptions_count + 1 WHERE code = $1',
        [code],
      )
      await client.query(
        `INSERT INTO wallet_ledger (user_id, delta_paid, delta_promo, reason, idempotency_key, ref_id, created_at)
         VALUES ($1, 0, $2, $3, $4, $5, $6)
         ON CONFLICT (idempotency_key) DO NOTHING`,
        [
          userId,
          grant.actualAward,
          `promo_code:${code}`,
          `promo_code:${code}:${userId}`,
          code,
          now,
        ],
      )

      const nextExp = grant.nextExpiresAtMs ? new Date(grant.nextExpiresAtMs) : null
      row.promo_balance = grant.nextPromo
      row.promo_expires_at = nextExp
      await client.query(
        `UPDATE wallet_accounts
         SET promo_balance = $2, promo_expires_at = $3, updated_at = $4
         WHERE user_id = $1`,
        [userId, row.promo_balance, nextExp, now],
      )

      return {
        status: 'redeemed',
        code,
        coinsAwarded: grant.actualAward,
        wallet: await this.buildSnapshot(client, row, now),
      }
    })
  }
}
