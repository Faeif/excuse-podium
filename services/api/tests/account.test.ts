import { Hono } from 'hono'
import { Pool } from 'pg'
import { describe, expect, it, vi } from 'vitest'
import { withUserScope } from '../src/adapters/postgres.ts'
import { AppError } from '../src/lib/errors.ts'
import { hashPassword } from '../src/lib/passwordHash.ts'
import { registerAccountRoutes } from '../src/routes/account.ts'

const LOCAL_PG_URL =
  process.env.TEST_DATABASE_URL ?? 'postgres://ep:ep_dev_password@127.0.0.1:5432/excuse_podium'

function isLocalPg(url: string): boolean {
  try {
    const host = new URL(url).hostname
    return host === '127.0.0.1' || host === 'localhost'
  } catch {
    return false
  }
}

function makeAccountApp(deps: Parameters<typeof registerAccountRoutes>[1]) {
  const app = new Hono<{ Variables: { requestId: string } }>()
  app.onError((err, c) =>
    err instanceof AppError
      ? c.json({ error: err.code }, err.status)
      : c.json({ error: 'INTERNAL_ERROR' }, 500),
  )
  registerAccountRoutes(app, deps)
  return app
}

describe('GP-09 PDPA account summary & deletion routes', () => {
  it('rejects unauthenticated DELETE /api/account/data with 401', async () => {
    const app = makeAccountApp({ getAuthUserId: async () => null })
    const res = await app.request('/api/account/data', { method: 'DELETE' })
    expect(res.status).toBe(401)
  })

  it('keeps the account when its membership could not be ended, so nobody pays for nothing', async () => {
    let mutations = 0
    const connect = async () => ({
      query: async (sql: string) => {
        if (/^(DELETE|UPDATE|INSERT)\b/i.test(sql.trim())) {
          mutations += 1
          throw new Error('must not mutate')
        }
        if (sql.includes('to_regclass')) return { rows: [{ reg: null }], rowCount: 1 }
        return { rows: [], rowCount: 0 }
      },
      release: () => undefined,
    })
    const app = makeAccountApp({
      pool: { connect } as unknown as Pool,
      getAuthUserId: async () => 'u1',
      stripe: {
        secretKey: 'sk_test_x',
        fetchFn: async () => new Response('down', { status: 503 }),
      },
    })
    expect((await app.request('/api/account/data', { method: 'DELETE' })).status).toBe(500)
    expect(mutations).toBe(0)
  })

  it('rejects wrong or missing password before touching Stripe, voices, or database rows', async () => {
    const storedHash = await hashPassword('correct-horse-battery')
    const stripeFetch = vi.fn(async () => new Response('{}', { status: 200 }))
    const forgetVoice = vi.fn(async () => undefined)
    let mutations = 0
    const connect = async () => ({
      query: async (sql: string) => {
        if (/^(DELETE|UPDATE|INSERT)\b/i.test(sql.trim())) {
          mutations += 1
          throw new Error('must not mutate')
        }
        if (sql.includes('to_regclass')) return { rows: [{ reg: 'account' }], rowCount: 1 }
        if (sql.includes('FROM "account"')) {
          return { rows: [{ password: storedHash }], rowCount: 1 }
        }
        return { rows: [], rowCount: 0 }
      },
      release: () => undefined,
    })
    const app = makeAccountApp({
      pool: { connect } as unknown as Pool,
      getAuthUserId: async () => 'u-cred',
      stripe: { secretKey: 'sk_test_x', fetchFn: stripeFetch },
      forgetVoice,
    })

    // Missing password
    const missingRes = await app.request('/api/account/data', { method: 'DELETE' })
    expect(missingRes.status).toBe(403)
    expect(await missingRes.json()).toEqual({ error: 'WRONG_PASSWORD' })

    // Wrong password
    const wrongRes = await app.request('/api/account/data', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'not-the-password' }),
    })
    expect(wrongRes.status).toBe(403)
    expect(await wrongRes.json()).toEqual({ error: 'WRONG_PASSWORD' })

    // Rate-limits brute-force attempts on the 6th try
    for (let i = 0; i < 3; i++) {
      const res = await app.request('/api/account/data', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: `guess-${i}` }),
      })
      expect(res.status).toBe(403)
    }
    const throttledRes = await app.request('/api/account/data', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'correct-horse-battery' }),
    })
    expect(throttledRes.status).toBe(429)
    expect(stripeFetch).not.toHaveBeenCalled()
    expect(forgetVoice).not.toHaveBeenCalled()
    expect(mutations).toBe(0)
  })

  it('requires password for credential accounts and deletes all user rows under PostgreSQL 16 RLS', async () => {
    if (!isLocalPg(LOCAL_PG_URL)) return
    const pool = new Pool({ connectionString: LOCAL_PG_URL, max: 2 })
    let reachable = false
    try {
      await pool.query('SELECT 1')
      reachable = true
    } catch {
      reachable = false
    }
    if (!reachable) {
      await pool.end()
      return
    }

    const userId = `pdpa-cred-${Date.now()}`
    const oauthUserId = `pdpa-oauth-${Date.now()}`
    try {
      const secretPass = 'StageSecret!2026'
      const hashed = await hashPassword(secretPass)

      await withUserScope(pool, userId, async (client) => {
        await client.query(
          `INSERT INTO "user" (id, name, email, "emailVerified", "createdAt", "updatedAt") VALUES ($1, 'Cred User', $2, true, NOW(), NOW())`,
          [userId, `${userId}@example.com`],
        )
        await client.query(
          `INSERT INTO "account" (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt") VALUES ($1, $2, 'credential', $2, $3, NOW(), NOW())`,
          [`acc-${userId}`, userId, hashed],
        )
        await client.query(
          'INSERT INTO wallet_accounts (user_id, paid_balance, promo_balance) VALUES ($1, 100, 20)',
          [userId],
        )
        await client.query(
          "INSERT INTO cloned_voices (voice_id, user_id, name, status) VALUES ($1, $2, 'Test Voice', 'ready')",
          [`voice-${userId}`, userId],
        )
        await client.query(
          "INSERT INTO ending_unlocks (user_id, stage_id, ending_key) VALUES ($1, 'classroom-r301', 'saved')",
          [userId],
        )
      })

      const app = makeAccountApp({ pool, getAuthUserId: async () => userId })

      const sumRes = await app.request('/api/account/summary')
      expect(sumRes.status).toBe(200)
      const sumBody = (await sumRes.json()) as {
        summary: {
          clonedVoices: number
          endingUnlocks: number
          walletBalance: number
          hasPassword: boolean
        }
      }
      expect(sumBody.summary.clonedVoices).toBe(1)
      expect(sumBody.summary.endingUnlocks).toBe(1)
      expect(sumBody.summary.walletBalance).toBe(120)
      expect(sumBody.summary.hasPassword).toBe(true)

      // Wrong password keeps all rows untouched
      const badDelRes = await app.request('/api/account/data', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'wrong-password' }),
      })
      expect(badDelRes.status).toBe(403)
      expect(await badDelRes.json()).toEqual({ error: 'WRONG_PASSWORD' })

      // Right password deletes every user row including auth tables
      const delRes = await app.request('/api/account/data', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: secretPass }),
      })
      expect(delRes.status).toBe(200)
      const delBody = (await delRes.json()) as {
        deleted: boolean
        deletedCounts: {
          walletAccounts: number
          clonedVoices: number
          endingUnlocks: number
          authAccounts: number
          authUsers: number
        }
      }
      expect(delBody.deleted).toBe(true)
      expect(delBody.deletedCounts.walletAccounts).toBe(1)
      expect(delBody.deletedCounts.clonedVoices).toBe(1)
      expect(delBody.deletedCounts.endingUnlocks).toBe(1)
      expect(delBody.deletedCounts.authAccounts).toBe(1)
      expect(delBody.deletedCounts.authUsers).toBe(1)

      const afterRes = await app.request('/api/account/summary')
      const afterBody = (await afterRes.json()) as {
        summary: {
          clonedVoices: number
          endingUnlocks: number
          walletBalance: number
          hasPassword: boolean
        }
      }
      expect(afterBody.summary.clonedVoices).toBe(0)
      expect(afterBody.summary.endingUnlocks).toBe(0)
      expect(afterBody.summary.walletBalance).toBe(0)
      expect(afterBody.summary.hasPassword).toBe(false)

      // OAuth-only account has hasPassword: false and deletes without password
      await withUserScope(pool, oauthUserId, async (client) => {
        await client.query(
          `INSERT INTO "user" (id, name, email, "emailVerified", "createdAt", "updatedAt") VALUES ($1, 'Google User', $2, true, NOW(), NOW())`,
          [oauthUserId, `${oauthUserId}@example.com`],
        )
        await client.query(
          `INSERT INTO "account" (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt") VALUES ($1, $2, 'google', $2, NULL, NOW(), NOW())`,
          [`acc-${oauthUserId}`, oauthUserId],
        )
      })
      const oauthApp = makeAccountApp({ pool, getAuthUserId: async () => oauthUserId })
      const oauthSum = (await (await oauthApp.request('/api/account/summary')).json()) as {
        summary: { hasPassword: boolean }
      }
      expect(oauthSum.summary.hasPassword).toBe(false)
      const oauthDel = await oauthApp.request('/api/account/data', { method: 'DELETE' })
      expect(oauthDel.status).toBe(200)
    } finally {
      await pool.query('DELETE FROM "user" WHERE id = ANY($1::text[])', [[userId, oauthUserId]])
      await pool.end()
    }
  })
})
