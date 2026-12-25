import type { PlanView } from '@ep/contracts'
import { loadPlans } from '@ep/scenarios'
import type { Hono } from 'hono'
import type { Pool } from 'pg'
import { editsThisMonth } from '../adapters/connections.ts'
import { withUserScope } from '../adapters/postgres.ts'
import type { WalletStore } from '../domain/billing.ts'
import { coinEvent, planOf } from '../domain/plan.ts'
import { AppError } from '../lib/errors.ts'

interface PlanRouteDeps {
  pool?: Pool
  walletStore: Pick<WalletStore, 'getOrInitWallet'>
  getAuthUserId: (req: Request) => Promise<string | null>
}

export function registerPlanRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  { pool, walletStore, getAuthUserId }: PlanRouteDeps,
): void {
  const plans = loadPlans()
  app.get('/api/plan', async (c) => {
    const user = await getAuthUserId(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (!pool) throw new AppError(503, 'INTERNAL_ERROR')
    const [wallet, used] = await Promise.all([
      walletStore.getOrInitWallet(user),
      withUserScope(pool, user, async (db) => {
        const { rows } = await db.query<{ total: number }>(
          'SELECT count(*)::int AS total FROM created_stories WHERE author_id=$1',
          [user],
        )
        return { stories: rows[0]?.total ?? 0, edits: await editsThisMonth(db, user) }
      }),
    ])
    const plan = planOf(wallet)
    return c.json({
      plan,
      until: wallet.creatorActiveUntil ?? wallet.passActiveUntil,
      stories: { used: used.stories, limit: plans[plan].stories },
      edits: { used: used.edits, limit: plans[plan].connectorEdits },
      plans,
      history: wallet.recentLedger.map(coinEvent),
    } satisfies PlanView)
  })
}
