import { randomUUID } from 'node:crypto'
import type { ApiErrorCode } from '@ep/contracts'
import { loadStoryChatRules } from '@ep/scenarios'
import type { Context } from 'hono'
import { stream } from 'hono/streaming'
import { z } from 'zod'
import type { ChatPurse } from '../adapters/chatPurse.ts'
import {
  type ConcurrencyLockStore,
  enforceLimit,
  InMemoryConcurrencyLockStore,
  InMemoryRateLimiterStore,
  type RateLimiterStore,
} from '../adapters/distributedLimits.ts'
import type { WalletStore } from '../domain/billing.ts'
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
  walletStore: Pick<WalletStore, 'holdAiCoins' | 'settleAiCoins'> & {
    getOrInitWallet?: WalletStore['getOrInitWallet']
  }
  getAuthUserId: (req: Request) => Promise<string | null>
  concurrencyLocks?: ConcurrencyLockStore | undefined
  rateLimiter?: RateLimiterStore | undefined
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

interface Sale {
  user: string
  spentOn: 'picture' | 'clip'
  coins: number
}

/** Sets coins aside before something is made, and only keeps them for what turned out. */
export function createTill({ purse, walletStore }: Pick<OrderDeps, 'purse' | 'walletStore'>) {
  const { usdPerCoin } = loadStoryChatRules()

  /** Gives what finishes the sale, or says why it cannot be paid. */
  return async function hold({ user, spentOn, coins }: Sale) {
    const holdKey = `${spentOn}:${randomUUID()}`
    const snap = walletStore.getOrInitWallet ? await walletStore.getOrInitWallet(user) : null
    const tier =
      snap &&
      (snap.paidBalance > 0 || snap.passActiveUntil !== null || snap.creatorActiveUntil !== null)
        ? 'paid'
        : 'free'
    const activePurse = purse.forTier ? purse.forTier(tier) : purse
    const held = await walletStore.holdAiCoins(user, holdKey, coins)
    const isPaid = held === coins
    if (isPaid && (await activePurse.hold(coins * usdPerCoin)))
      return async ({ usd, result }: OrderOutcome) => {
        await walletStore.settleAiCoins(user, holdKey, 'id' in result ? coins : 0, spentOn)
        await activePurse.settle(coins * usdPerCoin, usd ?? coins * usdPerCoin)
        return result
      }
    if (held > 0) await walletStore.settleAiCoins(user, holdKey, 0, spentOn)
    throw new AppError(isPaid ? 503 : 402, 'QUOTA_EXCEEDED')
  }
}

/** Takes an order for something the AI makes in half a minute, and only charges for what turned out. */
export function takeOrders<Job extends { user: string }>(
  { getAuthUserId, concurrencyLocks, rateLimiter: providedLimiter, ...paying }: OrderDeps,
  { spentOn, perHour, prepare, coinsFor, make }: OrderKind<Job>,
) {
  const hold = createTill(paying)
  const rateLimiter = providedLimiter ?? new InMemoryRateLimiterStore()
  const locks = concurrencyLocks ?? new InMemoryConcurrencyLockStore()
  const lockScope = `paid-order:${spentOn}`
  const lockTtlMs = spentOn === 'clip' ? 300_000 : 120_000

  async function answer(c: Context, user: string, lockToken: string) {
    const key = z.uuid().safeParse(c.req.header('X-Idempotency-Key'))
    if (!key.success) throw new AppError(400, 'BAD_REQUEST')
    const job = await prepare(user, key.data, await c.req.json().catch(() => null))
    if (!('user' in job)) {
      await locks.release(lockScope, user, lockToken)
      return c.json(job)
    }
    const settle = await hold({ user, spentOn, coins: coinsFor(job) })
    c.header('Content-Type', 'application/json; charset=utf-8')
    c.header('X-Accel-Buffering', 'no')
    return stream(c, async (out) => {
      const heartbeat = setInterval(() => void out.write(' '), HEARTBEAT_MS)
      // Goes on when somebody leaves the page: what was made is then in their library.
      const result = await make(job)
        .then(settle)
        .finally(async () => {
          clearInterval(heartbeat)
          await locks.release(lockScope, user, lockToken)
        })
      await out.write(JSON.stringify(result))
    })
  }

  return async (c: Context) => {
    const user = await getAuthUserId(c.req.raw)
    if (!user) throw new AppError(401, 'UNAUTHORIZED')
    await enforceLimit(rateLimiter, `paid-order:${spentOn}`, user, perHour, HOUR_MS)
    const lockToken = await locks.acquire(lockScope, user, lockTtlMs)
    if (!lockToken) throw new AppError(409, 'INVALID_PHASE')
    try {
      return await answer(c, user, lockToken)
    } catch (error) {
      await locks.release(lockScope, user, lockToken)
      throw error
    }
  }
}
