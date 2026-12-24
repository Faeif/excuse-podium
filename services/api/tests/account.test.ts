import { Hono } from 'hono'
import { Pool } from 'pg'
import { describe, expect, it } from 'vitest'
import { withUserScope } from '../src/adapters/postgres.ts'
import { AppError } from '../src/lib/errors.ts'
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

describe('GP-09 PDPA account summary & deletion routes', () => {
  it('rejects unauthenticated DELETE /api/account/data with 401', async () => {
    const app = new Hono<{ Variables: { requestId: string } }>()
    app.onError((err, c) =>
      err instanceof AppError
        ? c.json({ error: err.code }, err.status)
        : c.json({ error: 'INTERNAL_ERROR' }, 500),
    )
    registerAccountRoutes(app, { getAuthUserId: async () => null })
    const res = await app.request('/api/account/data', { method: 'DELETE' })
    expect(res.status).toBe(401)
  })

  it('keeps the account when its membership could not be ended, so nobody pays for nothing', async () => {
    const app = new Hono<{ Variables: { requestId: string } }>()
    app.onError((_err, c) => c.json({}, 500))
    let queries = 0
    const connect = async () => {
      queries += 1
      throw new Error('must not be reached')
    }
    registerAccountRoutes(app, {
      pool: { connect } as unknown as Pool,
      getAuthUserId: async () => 'u1',
      stripe: {
        secretKey: 'sk_test_x',
        fetchFn: async () => new Response('down', { status: 503 }),
      },
    })
    expect((await app.request('/api/account/data', { method: 'DELETE' })).status).toBe(500)
    expect(queries).toBe(0)
  })

  it('genuinely deletes user rows from local PostgreSQL 16 under RLS', async () => {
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

    const userId = `pdpa-test-${Date.now()}`
    try {
      await withUserScope(pool, userId, async (client) => {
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

      const app = new Hono<{ Variables: { requestId: string } }>()
      app.onError((err, c) =>
        err instanceof AppError
          ? c.json({ error: err.code }, err.status)
          : c.json({ error: 'INTERNAL_ERROR' }, 500),
      )
      registerAccountRoutes(app, { pool, getAuthUserId: async () => userId })

      const sumRes = await app.request('/api/account/summary')
      expect(sumRes.status).toBe(200)
      const sumBody = (await sumRes.json()) as {
        summary: { clonedVoices: number; endingUnlocks: number; walletBalance: number }
      }
      expect(sumBody.summary.clonedVoices).toBe(1)
      expect(sumBody.summary.endingUnlocks).toBe(1)
      expect(sumBody.summary.walletBalance).toBe(120)

      const delRes = await app.request('/api/account/data', { method: 'DELETE' })
      expect(delRes.status).toBe(200)
      const delBody = (await delRes.json()) as {
        deleted: boolean
        deletedCounts: { walletAccounts: number; clonedVoices: number; endingUnlocks: number }
      }
      expect(delBody.deleted).toBe(true)
      expect(delBody.deletedCounts.walletAccounts).toBe(1)
      expect(delBody.deletedCounts.clonedVoices).toBe(1)
      expect(delBody.deletedCounts.endingUnlocks).toBe(1)

      const afterRes = await app.request('/api/account/summary')
      const afterBody = (await afterRes.json()) as {
        summary: { clonedVoices: number; endingUnlocks: number; walletBalance: number }
      }
      expect(afterBody.summary.clonedVoices).toBe(0)
      expect(afterBody.summary.endingUnlocks).toBe(0)
      expect(afterBody.summary.walletBalance).toBe(0)
    } finally {
      await pool.end()
    }
  })
})
