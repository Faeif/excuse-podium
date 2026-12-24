import { randomUUID } from 'node:crypto'
import type { ApiErrorCode } from '@ep/contracts'
import { loadStoryChatRules } from '@ep/scenarios'
import type { Context } from 'hono'
import { stream } from 'hono/streaming'
import { z } from 'zod'
import type { ChatPurse } from '../adapters/chatPurse.ts'
import type { WalletStore } from '../domain/billing.ts'
import { SlidingWindowLimiter } from '../domain/voice.ts'
import { AppError } from '../lib/errors.ts'

const HOUR_MS = 60 * 60_000
/** Proxies hang up on a connection that says nothing for a minute, and JSON may start with spaces. */
const HEARTBEAT_MS = 15_000

export interface OrderOutcome {
  /** What it cost us, also when nothing came of it. Null when nobody can say. */
  usd: number | null
  result: { id: string } | { error: ApiErrorCode }
}

export interface OrderDeps {
  purse: ChatPurse
  walletStore: Pick<WalletStore, 'holdAiCoins' | 'settleAiCoins'>
  getAuthUserId: (req: Request) => Promise<string | null>
}

interface OrderKind<Job extends { user: string }> {
  spentOn: 'picture' | 'clip'
  perHour: number
  /** Everything that can be said before it costs anything. An order that was filled gives its item. */
  prepare: (user: string, key: string, body: unknown) => Promise<Job | { id: string }>
  coinsFor: (job: Job) => number
  /** What was made is in the library when this ends well. */
  make: (job: Job) => Promise<OrderOutcome>
}

/** Takes an order for something the AI makes in half a minute, and only charges for what turned out. */
export function takeOrders<Job extends { user: string }>(
  { purse, walletStore, getAuthUserId }: OrderDeps,
  { spentOn, perHour, prepare, coinsFor, make }: OrderKind<Job>,
) {
  const { usdPerCoin } = loadStoryChatRules()
  const limiter = new SlidingWindowLimiter(perHour, HOUR_MS)
  const busy = new Set<string>()

  /** Sets the coins aside, or says why it cannot be paid. */
  async function hold(user: string, holdKey: string, coins: number) {
    const held = await walletStore.holdAiCoins(user, holdKey, coins)
    const isPaid = held === coins
    if (isPaid && (await purse.hold(coins * usdPerCoin))) return
    if (held > 0) await walletStore.settleAiCoins(user, holdKey, 0, spentOn)
    throw new AppError(isPaid ? 503 : 402, 'QUOTA_EXCEEDED')
  }

  async function makePaid(job: Job, holdKey: string, coins: number) {
    const { usd, result } = await make(job)
    await walletStore.settleAiCoins(job.user, holdKey, 'id' in result ? coins : 0, spentOn)
    await purse.settle(coins * usdPerCoin, usd ?? coins * usdPerCoin)
    return result
  }

  async function answer(c: Context, user: string) {
    const key = z.uuid().safeParse(c.req.header('X-Idempotency-Key'))
    if (!key.success) throw new AppError(400, 'BAD_REQUEST')
    const job = await prepare(user, key.data, await c.req.json().catch(() => null))
    if (!('user' in job)) {
      busy.delete(user)
      return c.json(job)
    }
    const coins = coinsFor(job)
    const holdKey = `${spentOn}:${randomUUID()}`
    await hold(user, holdKey, coins)
    c.header('Content-Type', 'application/json; charset=utf-8')
    c.header('X-Accel-Buffering', 'no')
    return stream(c, async (out) => {
      const heartbeat = setInterval(() => void out.write(' '), HEARTBEAT_MS)
      // Goes on when somebody leaves the page: what was made is then in their library.
      const result = await makePaid(job, holdKey, coins).finally(() => {
        clearInterval(heartbeat)
        busy.delete(user)
      })
      await out.write(JSON.stringify(result))
    })
  }

  return async (c: Context) => {
    const user = await getAuthUserId(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    if (busy.has(user)) throw new AppError(409, 'INVALID_PHASE')
    if (!limiter.allow(user)) throw new AppError(429, 'RATE_LIMITED')
    busy.add(user)
    try {
      return await answer(c, user)
    } catch (error) {
      busy.delete(user)
      throw error
    }
  }
}
