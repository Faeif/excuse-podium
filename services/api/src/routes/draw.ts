import { randomUUID } from 'node:crypto'
import { type DrawModels, DrawOrder } from '@ep/contracts'
import { type DrawRules, loadStoryChatRules } from '@ep/scenarios'
import type { Context, Hono } from 'hono'
import { stream } from 'hono/streaming'
import { z } from 'zod'
import type { ChatPurse } from '../adapters/chatPurse.ts'
import type { WalletStore } from '../domain/billing.ts'
import type { Drawer, DrawJob } from '../domain/drawer.ts'
import { SlidingWindowLimiter } from '../domain/voice.ts'
import { AppError } from '../lib/errors.ts'

const HOUR_MS = 60 * 60_000
/** Proxies hang up on a connection that says nothing for a minute, and JSON may start with spaces. */
const HEARTBEAT_MS = 15_000

interface Deps {
  drawer: Drawer
  rules: DrawRules
  purse: ChatPurse
  walletStore: Pick<WalletStore, 'holdAiCoins' | 'settleAiCoins'>
  getAuthUserId: (req: Request) => Promise<string | null>
}

export function registerDrawRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  { drawer, rules, purse, walletStore, getAuthUserId }: Deps,
): void {
  const { usdPerCoin } = loadStoryChatRules()
  const limiter = new SlidingWindowLimiter(rules.perHour, HOUR_MS)
  const busy = new Set<string>()

  async function readJob(c: Context, user: string) {
    const key = z.uuid().safeParse(c.req.header('X-Idempotency-Key'))
    const order = DrawOrder.safeParse(await c.req.json().catch(() => null))
    if (!key.success || !order.success) throw new AppError(400, 'BAD_REQUEST')
    return drawer.prepare(user, key.data, order.data)
  }

  /** Sets the coins aside, or says why the picture cannot be paid. */
  async function hold(user: string, holdKey: string, coins: number) {
    const held = await walletStore.holdAiCoins(user, holdKey, coins)
    const isPaid = held === coins
    if (isPaid && (await purse.hold(coins * usdPerCoin))) return
    if (held > 0) await walletStore.settleAiCoins(user, holdKey, 0, 'picture')
    throw new AppError(isPaid ? 503 : 402, 'QUOTA_EXCEEDED')
  }

  /** What did not turn out is not paid. */
  async function drawPaid(job: DrawJob, holdKey: string, coins: number) {
    const { usd, result } = await drawer.draw(job)
    await walletStore.settleAiCoins(job.user, holdKey, 'id' in result ? coins : 0, 'picture')
    await purse.settle(coins * usdPerCoin, usd)
    return result
  }

  app.get('/api/library/draw', (c) => {
    const models: DrawModels = rules.models.map(({ id, name, coins }) => ({ id, name, coins }))
    return c.json(models)
  })

  app.post('/api/library/draw', async (c) => {
    const user = await getAuthUserId(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (busy.has(user)) throw new AppError(409, 'INVALID_PHASE')
    if (!limiter.allow(user)) throw new AppError(429, 'RATE_LIMITED')
    busy.add(user)
    try {
      const job = await readJob(c, user)
      if ('id' in job) {
        busy.delete(user)
        return c.json(job)
      }
      const coins = job.model.coins[job.subject.kind]
      const holdKey = `picture:${randomUUID()}`
      await hold(user, holdKey, coins)
      c.header('Content-Type', 'application/json; charset=utf-8')
      c.header('X-Accel-Buffering', 'no')
      return stream(c, async (out) => {
        const heartbeat = setInterval(() => void out.write(' '), HEARTBEAT_MS)
        // Goes on when somebody leaves the page: the picture is then in their library.
        const result = await drawPaid(job, holdKey, coins).finally(() => {
          clearInterval(heartbeat)
          busy.delete(user)
        })
        await out.write(JSON.stringify(result))
      })
    } catch (error) {
      busy.delete(user)
      throw error
    }
  })
}
