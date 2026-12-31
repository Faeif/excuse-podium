import type { Hono } from 'hono'
import type { Pool, PoolClient } from 'pg'
import { z } from 'zod'
import {
  InMemoryRateLimiterStore,
  type RateLimiterStore,
  rateLimitHeaders,
} from '../adapters/distributedLimits.ts'
import type { FileStore } from '../adapters/fileStore.ts'
import { withUserScope } from '../adapters/postgres.ts'
import { endMemberships, type StripeAccess } from '../adapters/stripe.ts'
import { hashNormalizedMailbox } from '../domain/billing.ts'
import { removeFilm } from '../domain/ownClips.ts'
import { readPictureRow, removeFiles } from '../domain/ownPictures.ts'
import { AppError } from '../lib/errors.ts'
import { isPassword } from '../lib/passwordHash.ts'

const DELETE_ATTEMPTS_PER_USER = 5
const DELETE_WINDOW_MS = 15 * 60_000

const DeleteAccountBody = z
  .object({
    password: z.string().max(512).optional(),
  })
  .strict()

export type AccountRouteDeps = {
  pool?: Pool
  grantSecret?: string | undefined
  stripe?: StripeAccess
  files?: FileStore
  /** Deletes a cloned voice wherever it is kept outside the database. */
  forgetVoice?: (voiceId: string) => Promise<void>
  /** Evicts Redis-cached sessions for this user so deleted accounts cannot keep using tokens. */
  revokeUserSessions?: (userId: string) => Promise<void>
  rateLimiter?: RateLimiterStore | undefined
  getAuthUserId?: (req: Request) => Promise<string | null>
}

export type AccountDataSummary = {
  clonedVoices: number
  endingUnlocks: number
  matchesHosted: number
  walletBalance: number
  hasPassword: boolean
}

export type AccountDeletionCounts = {
  clonedVoices: number
  endingUnlocks: number
  promoRedemptions: number
  walletLedger: number
  walletAccounts: number
  matchesAnonymized: number
  customEpisodes: number
  authSessions: number
  authAccounts: number
  authUsers: number
}

async function tableExists(client: PoolClient, tableName: string): Promise<boolean> {
  const res = await client.query<{ reg: string | null }>('SELECT to_regclass($1) AS reg', [
    tableName,
  ])
  return Boolean(res.rows[0]?.reg)
}

export async function getAccountSummary(pool: Pool, userId: string): Promise<AccountDataSummary> {
  return withUserScope(pool, userId, async (client) => {
    const counts: AccountDataSummary = {
      clonedVoices: 0,
      endingUnlocks: 0,
      matchesHosted: 0,
      walletBalance: 0,
      hasPassword: false,
    }
    if (await tableExists(client, 'public.cloned_voices')) {
      const r = await client.query<{ n: string }>(
        'SELECT count(*)::text AS n FROM cloned_voices WHERE user_id = $1',
        [userId],
      )
      counts.clonedVoices = Number(r.rows[0]?.n ?? 0)
    }
    if (await tableExists(client, 'public.ending_unlocks')) {
      const r = await client.query<{ n: string }>(
        'SELECT count(*)::text AS n FROM ending_unlocks WHERE user_id = $1',
        [userId],
      )
      counts.endingUnlocks = Number(r.rows[0]?.n ?? 0)
    }
    if (await tableExists(client, 'public.matches')) {
      const r = await client.query<{ n: string }>(
        'SELECT count(*)::text AS n FROM matches WHERE host_user_id = $1',
        [userId],
      )
      counts.matchesHosted = Number(r.rows[0]?.n ?? 0)
    }
    if (await tableExists(client, 'public.wallet_accounts')) {
      const r = await client.query<{ bal: string }>(
        'SELECT COALESCE(SUM(paid_balance + promo_balance), 0)::text AS bal FROM wallet_accounts WHERE user_id = $1',
        [userId],
      )
      counts.walletBalance = Number(r.rows[0]?.bal ?? 0)
    }
    if (await tableExists(client, 'public."account"')) {
      const r = await client.query<{ password: string | null }>(
        `SELECT password FROM "account" WHERE "userId" = $1 AND "providerId" = 'credential' AND password IS NOT NULL LIMIT 1`,
        [userId],
      )
      counts.hasPassword = Boolean(r.rows[0]?.password)
    }
    return counts
  })
}

export async function deleteAllUserAccountData(
  pool: Pool,
  userId: string,
  grantSecret?: string,
): Promise<AccountDeletionCounts> {
  return withUserScope(pool, userId, async (client) => {
    // Record one-way normalized mailbox hash before removing user so deleting & re-signing up
    // cannot infinitely farm welcome Play Bonus, AI Trial, and first-topup x2 grants.
    if (
      grantSecret &&
      (await tableExists(client, 'public."user"')) &&
      (await tableExists(client, 'public.claimed_free_grants'))
    ) {
      const userRes = await client.query<{ email: string }>(
        'SELECT email FROM "user" WHERE id = $1 LIMIT 1',
        [userId],
      )
      const email = userRes.rows[0]?.email
      if (email) {
        await client.query(
          'INSERT INTO claimed_free_grants (email_hash) VALUES ($1) ON CONFLICT (email_hash) DO NOTHING',
          [hashNormalizedMailbox(email, grantSecret)],
        )
      }
    }

    const deleted: AccountDeletionCounts = {
      clonedVoices: 0,
      endingUnlocks: 0,
      promoRedemptions: 0,
      walletLedger: 0,
      walletAccounts: 0,
      matchesAnonymized: 0,
      customEpisodes: 0,
      authSessions: 0,
      authAccounts: 0,
      authUsers: 0,
    }

    if (await tableExists(client, 'public.ending_unlocks')) {
      const r = await client.query('DELETE FROM ending_unlocks WHERE user_id = $1', [userId])
      deleted.endingUnlocks = r.rowCount ?? 0
    }
    if (await tableExists(client, 'public.cloned_voices')) {
      const r = await client.query('DELETE FROM cloned_voices WHERE user_id = $1', [userId])
      deleted.clonedVoices = r.rowCount ?? 0
    }
    if (await tableExists(client, 'public.promo_redemptions')) {
      const r = await client.query('DELETE FROM promo_redemptions WHERE user_id = $1', [userId])
      deleted.promoRedemptions = r.rowCount ?? 0
    }
    if (await tableExists(client, 'public.wallet_ledger')) {
      const r = await client.query('DELETE FROM wallet_ledger WHERE user_id = $1', [userId])
      deleted.walletLedger = r.rowCount ?? 0
    }
    if (await tableExists(client, 'public.wallet_accounts')) {
      const r = await client.query('DELETE FROM wallet_accounts WHERE user_id = $1', [userId])
      deleted.walletAccounts = r.rowCount ?? 0
    }
    if (await tableExists(client, 'public.episodes')) {
      await client.query('DELETE FROM episode_remixers WHERE user_id=$1', [userId])
      const result = await client.query('DELETE FROM episodes WHERE author_id=$1', [userId])
      deleted.customEpisodes = result.rowCount ?? 0
    }
    if (await tableExists(client, 'public.created_stories')) {
      const r = await client.query('DELETE FROM created_stories WHERE author_id=$1', [userId])
      deleted.customEpisodes += r.rowCount ?? 0
    }
    if (await tableExists(client, 'public.story_remixers')) {
      await client.query('DELETE FROM story_remixers WHERE user_id = $1', [userId])
    }
    if (await tableExists(client, 'public.creators')) {
      for (const table of ['creators', 'creator_followers', 'story_hearts'])
        await client.query(`DELETE FROM ${table} WHERE user_id = $1`, [userId])
    }
    if (await tableExists(client, 'public.pen_name_followers')) {
      for (const table of ['pen_name_followers', 'catalog_hearts'])
        await client.query(`DELETE FROM ${table} WHERE user_id = $1`, [userId])
    }
    if (await tableExists(client, 'public.story_progress')) {
      await client.query('DELETE FROM story_progress WHERE user_id = $1', [userId])
    }
    if (await tableExists(client, 'public.character_messages')) {
      await client.query('DELETE FROM character_messages WHERE user_id = $1', [userId])
    }
    if (await tableExists(client, 'public.character_threads')) {
      await client.query('DELETE FROM character_threads WHERE user_id = $1', [userId])
    }
    if (await tableExists(client, 'public.character_memories')) {
      await client.query('DELETE FROM character_memories WHERE user_id = $1', [userId])
    }
    if (await tableExists(client, 'public.notifications')) {
      await client.query('DELETE FROM notifications WHERE user_id = $1', [userId])
    }
    if (await tableExists(client, 'public.user_blocks')) {
      await client.query('DELETE FROM user_blocks WHERE user_id = $1 OR blocked_user_id = $1', [
        userId,
      ])
    }
    if (await tableExists(client, 'public.social_comment_hearts')) {
      await client.query('DELETE FROM social_comment_hearts WHERE user_id = $1', [userId])
    }
    if (await tableExists(client, 'public.social_comments')) {
      await client.query('DELETE FROM social_comments WHERE author_id = $1', [userId])
    }
    if (await tableExists(client, 'public.creator_post_hearts')) {
      await client.query('DELETE FROM creator_post_hearts WHERE user_id = $1', [userId])
    }
    if (await tableExists(client, 'public.creator_posts')) {
      await client.query('DELETE FROM creator_posts WHERE author_id = $1', [userId])
    }
    if (await tableExists(client, 'public.push_subscriptions')) {
      await client.query('DELETE FROM push_subscriptions WHERE user_id = $1', [userId])
    }
    if (await tableExists(client, 'public.story_challenges')) {
      await client.query('UPDATE story_challenges SET creator_id = NULL WHERE creator_id = $1', [
        userId,
      ])
    }
    if (await tableExists(client, 'public.story_challenge_replies')) {
      await client.query('UPDATE story_challenge_replies SET user_id = NULL WHERE user_id = $1', [
        userId,
      ])
    }
    if (await tableExists(client, 'public.birthdays')) {
      await client.query('DELETE FROM birthdays WHERE user_id = $1', [userId])
    }
    if (await tableExists(client, 'public.user_onboarding_state')) {
      await client.query('DELETE FROM user_onboarding_state WHERE user_id = $1', [userId])
    }
    if (await tableExists(client, 'public.creator_event_entries')) {
      await client.query('DELETE FROM creator_event_entries WHERE user_id = $1', [userId])
    }
    if (await tableExists(client, 'public.user_badges')) {
      await client.query('DELETE FROM user_badges WHERE user_id = $1', [userId])
    }
    if (await tableExists(client, 'public.content_reports')) {
      await client.query('DELETE FROM content_reports WHERE reporter_id = $1', [userId])
    }
    if (await tableExists(client, 'public.library_items')) {
      await client.query('DELETE FROM library_items WHERE user_id = $1', [userId])
    }
    if (await tableExists(client, 'public.connector_usage')) {
      for (const table of ['connector_usage', 'connector_coins', 'connector_activity'])
        await client.query(`DELETE FROM ${table} WHERE user_id = $1`, [userId])
    }
    if (await tableExists(client, 'public."oauthConsent"')) {
      for (const table of ['oauthAccessToken', 'oauthRefreshToken', 'oauthConsent'])
        await client.query(`DELETE FROM "${table}" WHERE "userId" = $1`, [userId])
    }
    if (await tableExists(client, 'public.ai_usage')) {
      await client.query('DELETE FROM ai_usage WHERE user_id = $1', [userId])
    }
    if (await tableExists(client, 'public.custom_episodes')) {
      const r = await client.query('DELETE FROM custom_episodes WHERE owner_user_id = $1', [userId])
      deleted.customEpisodes += r.rowCount ?? 0
    }
    if (await tableExists(client, 'public.matches')) {
      const r = await client.query(
        'UPDATE matches SET host_user_id = NULL WHERE host_user_id = $1',
        [userId],
      )
      deleted.matchesAnonymized = r.rowCount ?? 0
    }
    if (await tableExists(client, 'public."session"')) {
      const r = await client.query('DELETE FROM "session" WHERE "userId" = $1', [userId])
      deleted.authSessions = r.rowCount ?? 0
    }
    if (await tableExists(client, 'public."account"')) {
      const r = await client.query('DELETE FROM "account" WHERE "userId" = $1', [userId])
      deleted.authAccounts = r.rowCount ?? 0
    }
    if (await tableExists(client, 'public."user"')) {
      const r = await client.query('DELETE FROM "user" WHERE id = $1', [userId])
      deleted.authUsers = r.rowCount ?? 0
    }

    return deleted
  })
}

async function forgetAllVoices(
  pool: Pool,
  forget: (voiceId: string) => Promise<void>,
  userId: string,
): Promise<void> {
  const voices = await withUserScope(pool, userId, async (client) => {
    if (!(await tableExists(client, 'public.cloned_voices'))) return []
    const { rows } = await client.query<{ voice_id: string }>(
      'SELECT voice_id FROM cloned_voices WHERE user_id = $1',
      [userId],
    )
    return rows
  })
  for (const { voice_id } of voices) await forget(voice_id)
}

/** The files go before the rows that name them, so a failure halfway can be tried again. */
async function removeAllPictures(pool: Pool, files: FileStore, userId: string): Promise<void> {
  const kept = await withUserScope(pool, userId, async (client) => {
    if (!(await tableExists(client, 'public.library_items'))) return []
    const { rows } = await client.query(
      "SELECT id,kind,name,data FROM library_items WHERE user_id = $1 AND kind IN ('character','place','clip')",
      [userId],
    )
    return rows
  })
  for (const row of kept)
    await (row.kind === 'clip'
      ? removeFilm(files, row.id)
      : removeFiles(files, readPictureRow(row)))
}

async function findCredentialPasswordHash(pool: Pool, userId: string): Promise<string | null> {
  return withUserScope(pool, userId, async (client) => {
    if (!(await tableExists(client, 'public."account"'))) return null
    const r = await client.query<{ password: string | null }>(
      `SELECT password FROM "account" WHERE "userId" = $1 AND "providerId" = 'credential' AND password IS NOT NULL LIMIT 1`,
      [userId],
    )
    return r.rows[0]?.password ?? null
  })
}

async function readDeletePassword(req: Request): Promise<string | undefined> {
  const raw = await req.text().catch(() => '')
  if (raw.trim().length === 0) return undefined
  let parsedJson: unknown
  try {
    parsedJson = JSON.parse(raw)
  } catch {
    throw new AppError(400, 'BAD_REQUEST')
  }
  const parsed = DeleteAccountBody.safeParse(parsedJson)
  if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')
  return parsed.data.password
}

export function registerAccountRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  deps: AccountRouteDeps,
): void {
  const rateLimiter = deps.rateLimiter ?? new InMemoryRateLimiterStore()

  app.get('/api/account/summary', async (c) => {
    const userId = deps.getAuthUserId ? await deps.getAuthUserId(c.req.raw) : null
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')
    if (!deps.pool) {
      return c.json({
        summary: {
          clonedVoices: 0,
          endingUnlocks: 0,
          matchesHosted: 0,
          walletBalance: 0,
          hasPassword: false,
        },
      })
    }
    const summary = await getAccountSummary(deps.pool, userId)
    return c.json({ summary })
  })

  app.delete('/api/account/data', async (c) => {
    const userId = deps.getAuthUserId ? await deps.getAuthUserId(c.req.raw) : null
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')
    if (!deps.pool) throw new AppError(503, 'INTERNAL_ERROR')

    const password = await readDeletePassword(c.req.raw)
    const credentialHash = await findCredentialPasswordHash(deps.pool, userId)
    if (credentialHash) {
      const verdict = await rateLimiter.consume(
        'account-delete',
        userId,
        DELETE_ATTEMPTS_PER_USER,
        DELETE_WINDOW_MS,
      )
      if (!verdict.allowed) {
        throw new AppError(429, 'RATE_LIMITED', undefined, rateLimitHeaders(verdict))
      }
      if (!password || !(await isPassword({ hash: credentialHash, password }))) {
        throw new AppError(403, 'WRONG_PASSWORD')
      }
    }

    // First after auth: when this fails nothing is gone yet, and it can be tried again.
    if (deps.stripe) await endMemberships(deps.stripe, userId)
    if (deps.files) await removeAllPictures(deps.pool, deps.files, userId)
    if (deps.forgetVoice) await forgetAllVoices(deps.pool, deps.forgetVoice, userId)
    if (deps.revokeUserSessions) await deps.revokeUserSessions(userId)
    const deletedCounts = await deleteAllUserAccountData(deps.pool, userId, deps.grantSecret)
    return c.json({ deleted: true, deletedCounts })
  })
}
