import type { Hono } from 'hono'
import {
  BillingCurrency,
  CheckoutRequestSchema,
  COIN_COSTS,
  COIN_PACKS,
  type CoinPackSpec,
  costForSpendAction,
  createStripeCheckoutSession,
  DAILY_CHECKIN_COINS,
  DAY7_STREAK_BONUS_COINS,
  getCoinPack,
  InMemoryWalletStore,
  PackId,
  RedeemPromoRequestSchema,
  resolveCheckoutPaymentMethods,
  SpendCoinsRequestSchema,
  VIP_TIERS,
  verifyStripeWebhookSignature,
  type WalletStore,
} from '../domain/billing.ts'
import { extractBearerToken, verifyPlayerToken } from '../domain/roomToken.ts'
import { getPublicStageLore } from '../domain/stageLore.ts'
import { SlidingWindowLimiter } from '../domain/voice.ts'
import type { ApiEnv } from '../lib/env.ts'
import { AppError } from '../lib/errors.ts'

export type BillingRouteDeps = {
  env: ApiEnv
  walletStore?: WalletStore
  getAuthUserId?: (req: Request) => Promise<string | null>
  fetchFn?: typeof fetch
  checkoutLimiter?: SlidingWindowLimiter
  spendLimiter?: SlidingWindowLimiter
}

function getPriceIdForPack(env: ApiEnv, pack: CoinPackSpec): string | null {
  const val = env[pack.priceEnvKey]
  return typeof val === 'string' && val.trim() ? val.trim() : null
}

async function resolveActorUserId(
  req: Request,
  env: ApiEnv,
  getAuthUserId?: (req: Request) => Promise<string | null>,
): Promise<string | null> {
  if (getAuthUserId) {
    const authUser = await getAuthUserId(req).catch(() => null)
    if (authUser) return authUser
  }
  const bearer = extractBearerToken(req.headers.get('authorization') ?? undefined)
  if (bearer) {
    const claims = verifyPlayerToken(bearer, env.ROOM_TOKEN_SECRET)
    if (claims) return `player:${claims.playerId}`
  }
  return null
}

export function registerBillingRoutes<T extends { Variables: { requestId: string } }>(
  app: Hono<T>,
  deps: BillingRouteDeps,
) {
  const walletStore = deps.walletStore ?? new InMemoryWalletStore()
  const checkoutLimiter = deps.checkoutLimiter ?? new SlidingWindowLimiter(10, 60_000)
  const spendLimiter = deps.spendLimiter ?? new SlidingWindowLimiter(60, 60_000)
  const promoLimiter = new SlidingWindowLimiter(6, 60_000)

  app.get('/api/stages/:stageId/lore', (c) => {
    const stageId = c.req.param('stageId')
    return c.json({ lore: getPublicStageLore(stageId) })
  })

  app.get('/api/billing/catalog', async (c) => {
    const currencyParsed = BillingCurrency.safeParse(c.req.query('currency') ?? 'thb')
    const currency = currencyParsed.success ? currencyParsed.data : 'thb'
    const userId = await resolveActorUserId(c.req.raw, deps.env, deps.getAuthUserId)
    const wallet = userId ? await walletStore.getOrInitWallet(userId) : null
    const stripeConfigured = Boolean(deps.env.STRIPE_SECRET_KEY)

    return c.json({
      currency,
      stripeConfigured,
      costs: COIN_COSTS,
      checkin: { dailyCoins: DAILY_CHECKIN_COINS, day7BonusCoins: DAY7_STREAK_BONUS_COINS },
      firstTopupAvailable: wallet ? wallet.firstTopupAvailable : true,
      vipTiers: VIP_TIERS,
      packs: COIN_PACKS.map((pack) => ({
        id: pack.id,
        coins: pack.coins,
        baseCoins: pack.baseCoins,
        bonusPct: pack.bonusPct,
        liveMinutes: pack.liveMinutes,
        amount: currency === 'thb' ? pack.thbAmount : pack.usdAmount,
        currency,
        vipPoints: pack.vipPoints,
        unlocksVipLevel: pack.unlocksVipLevel,
        dailyBonusCoins: pack.dailyBonusCoins,
        assetId: pack.assetId,
        mode: pack.mode,
        firstTimeOnly: pack.firstTimeOnly,
        popular: pack.popular,
        bestValue: pack.bestValue,
        paymentMethods: resolveCheckoutPaymentMethods(pack, currency),
        available:
          (!pack.firstTimeOnly || (wallet ? wallet.firstTopupAvailable : true)) &&
          Boolean(getPriceIdForPack(deps.env, pack)),
      })),
    })
  })

  app.get('/api/billing/wallet', async (c) => {
    const userId = await resolveActorUserId(c.req.raw, deps.env, deps.getAuthUserId)
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')
    const wallet = await walletStore.getOrInitWallet(userId)
    return c.json({ wallet, costs: COIN_COSTS })
  })

  app.post('/api/billing/daily-checkin', async (c) => {
    const userId = await resolveActorUserId(c.req.raw, deps.env, deps.getAuthUserId)
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')
    const result = await walletStore.claimDailyCheckin(userId)
    return c.json(result)
  })

  app.post('/api/billing/pass-daily', async (c) => {
    const userId = await resolveActorUserId(c.req.raw, deps.env, deps.getAuthUserId)
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')
    const result = await walletStore.claimPassDaily(userId)
    return c.json(result)
  })

  app.post('/api/billing/redeem-code', async (c) => {
    const userId = await resolveActorUserId(c.req.raw, deps.env, deps.getAuthUserId)
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')
    if (!promoLimiter.allow(userId)) throw new AppError(429, 'RATE_LIMITED')

    const rawBody = await c.req.json().catch(() => null)
    const parsed = RedeemPromoRequestSchema.safeParse(rawBody)
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')

    const result = await walletStore.redeemPromoCode(userId, parsed.data.code)
    if (result.status === 'not_found') throw new AppError(404, 'NOT_FOUND')
    if (result.status === 'already_redeemed' || result.status === 'exhausted') {
      return c.json({ error: 'QUOTA_EXCEEDED', status: result.status, wallet: result.wallet }, 409)
    }
    return c.json({
      redeemed: true,
      code: result.code,
      coinsAwarded: result.coinsAwarded,
      wallet: result.wallet,
    })
  })

  app.post('/api/billing/spend', async (c) => {
    const userId = await resolveActorUserId(c.req.raw, deps.env, deps.getAuthUserId)
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')
    if (!spendLimiter.allow(userId)) throw new AppError(429, 'RATE_LIMITED')

    const rawBody = await c.req.json().catch(() => null)
    const parsed = SpendCoinsRequestSchema.safeParse(rawBody)
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')

    const amount = costForSpendAction(parsed.data.action)
    const result = await walletStore.spendCoins({
      userId,
      amount,
      reason: parsed.data.action,
      idempotencyKey: `${userId}:${parsed.data.idempotencyKey}`,
      refId: parsed.data.refId ?? null,
    })

    if (!result.ok) {
      return c.json(
        {
          error: 'QUOTA_EXCEEDED',
          requiredCoins: amount,
          wallet: result.wallet,
        },
        402,
      )
    }
    return c.json({
      ok: true,
      spent: amount,
      alreadyProcessed: result.alreadyProcessed,
      wallet: result.wallet,
    })
  })

  app.post('/api/billing/checkout', async (c) => {
    const userId = await resolveActorUserId(c.req.raw, deps.env, deps.getAuthUserId)
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')
    if (!checkoutLimiter.allow(userId)) throw new AppError(429, 'RATE_LIMITED')
    if (!deps.env.STRIPE_SECRET_KEY) throw new AppError(503, 'INTERNAL_ERROR')

    const rawBody = await c.req.json().catch(() => null)
    const parsed = CheckoutRequestSchema.safeParse(rawBody)
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')

    const pack = getCoinPack(parsed.data.packId)
    const priceId = getPriceIdForPack(deps.env, pack)
    if (!priceId) throw new AppError(503, 'INTERNAL_ERROR')

    const wallet = await walletStore.getOrInitWallet(userId)
    if (pack.firstTimeOnly && !wallet.firstTopupAvailable) {
      throw new AppError(409, 'QUOTA_EXCEEDED')
    }

    const baseOrigin = deps.env.APP_ORIGIN
    const returnPath = parsed.data.returnPath ?? '/'
    const sep = returnPath.includes('?') ? '&' : '?'
    const successUrl = `${baseOrigin}${returnPath}${sep}topup=success&pack=${pack.id}`
    const cancelUrl = `${baseOrigin}${returnPath}${sep}topup=cancel`

    const session = await createStripeCheckoutSession({
      stripeSecretKey: deps.env.STRIPE_SECRET_KEY,
      priceId,
      pack,
      currency: parsed.data.currency,
      userId,
      successUrl,
      cancelUrl,
      idempotencyKey: c.req.header('x-idempotency-key') ?? undefined,
      fetchFn: deps.fetchFn,
    })

    return c.json({
      sessionId: session.sessionId,
      checkoutUrl: session.checkoutUrl,
      packId: pack.id,
      currency: parsed.data.currency,
      paymentMethods: resolveCheckoutPaymentMethods(pack, parsed.data.currency),
    })
  })

  app.post('/api/billing/webhook', async (c) => {
    const secret = deps.env.STRIPE_WEBHOOK_SECRET
    if (!secret) throw new AppError(503, 'INTERNAL_ERROR')

    const rawBody = await c.req.text()
    const verified = verifyStripeWebhookSignature({
      rawBody,
      signatureHeader: c.req.header('stripe-signature'),
      webhookSecret: secret,
    })
    if (!verified) throw new AppError(400, 'BAD_REQUEST')

    const event = JSON.parse(rawBody) as {
      id?: string
      type?: string
      data?: {
        object?: {
          id?: string
          payment_status?: string
          client_reference_id?: string | null
          metadata?: Record<string, string | undefined>
          subscription_details?: { metadata?: Record<string, string | undefined> }
        }
      }
    }

    if (!event.id || !event.type) throw new AppError(400, 'BAD_REQUEST')
    const obj = event.data?.object
    const meta = {
      ...(obj?.subscription_details?.metadata ?? {}),
      ...(obj?.metadata ?? {}),
    }

    if (
      (event.type === 'checkout.session.completed' && obj?.payment_status !== 'unpaid') ||
      event.type === 'invoice.paid'
    ) {
      const userId = meta.user_id ?? obj?.client_reference_id ?? null
      const parsedPack = PackId.safeParse(meta.pack_id)
      if (userId && parsedPack.success) {
        const pack = getCoinPack(parsedPack.data)
        const result = await walletStore.creditCoins({
          userId,
          paidDelta: pack.coins,
          reason: `stripe:${pack.id}`,
          idempotencyKey: `stripe:${event.id}`,
          refId: obj?.id ?? event.id,
          markFirstTopupClaimed: pack.firstTimeOnly,
          extendPassDays: pack.mode === 'subscription' ? 31 : undefined,
          vipPointsDelta: pack.vipPoints,
        })
        return c.json({
          received: true,
          applied: result.applied,
          balance: result.wallet.totalBalance,
        })
      }
    }

    return c.json({ received: true, applied: false })
  })
}
