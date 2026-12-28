import type { Locale } from '@ep/contracts'
import type { Hono } from 'hono'
import english from '../../../../packages/i18n/messages/en/common.json' with { type: 'json' }
import thai from '../../../../packages/i18n/messages/th/common.json' with { type: 'json' }
import {
  enforceLimit,
  InMemoryRateLimiterStore,
  type RateLimiterStore,
  rateLimitHeaders,
} from '../adapters/distributedLimits.ts'
import { createCheckout, endMemberships, openMembershipPage } from '../adapters/stripe.ts'
import {
  BillingCurrency,
  CheckoutRequestSchema,
  COIN_COSTS,
  COIN_PACKS,
  type CoinPackSpec,
  costForSpendAction,
  DAILY_CHECKIN_COINS,
  DAY7_STREAK_BONUS_COINS,
  FREE_SOLO_AI_TURNS_PER_DAY,
  getCoinPack,
  InMemoryWalletStore,
  MAX_PROMO_BALANCE,
  PackId,
  RedeemPromoRequestSchema,
  resolveCheckoutPaymentMethods,
  SpendCoinsRequestSchema,
  VIP_TIERS,
  verifyStripeWebhookSignature,
  type WalletStore,
} from '../domain/billing.ts'
import { extractClientRegion } from '../domain/clientIp.ts'
import { LIVEKIT_METER_LEASE_TTL_SECONDS, type LiveMeterLeaseStore } from '../domain/liveTalk.ts'
import { isStepUp } from '../domain/plan.ts'
import { resolveDefaultCurrencyForRegion, resolvePricingTier } from '../domain/pppPricing.ts'
import { extractBearerToken, verifyPlayerToken } from '../domain/roomToken.ts'
import { getPublicStageLore } from '../domain/stageLore.ts'
import type { SlidingWindowLimiter } from '../domain/voice.ts'
import type { ApiEnv } from '../lib/env.ts'
import { AppError } from '../lib/errors.ts'

export type BillingRouteDeps = {
  env: ApiEnv
  walletStore?: WalletStore
  liveMeterLeases?: LiveMeterLeaseStore
  getAuthUserId?: (req: Request) => Promise<string | null>
  fetchFn?: typeof fetch
  checkoutLimiter?: SlidingWindowLimiter
  spendLimiter?: SlidingWindowLimiter
  rateLimiter?: RateLimiterStore | undefined
}

/** A month, and a day in which the next payment can arrive. */
const PAID_DAYS = 31

/** What a pack is called on the payment page. */
function nameOf(pack: CoinPackSpec, locale: Locale): string {
  const { packName, packCoins } = (locale === 'th' ? thai : english).voice.billing
  return `Excuse Podium · ${packName[pack.id]} · ${packCoins.replace('{{coins}}', String(pack.coins))}`
}

async function resolveAuthOnlyUserId(
  req: Request,
  getAuthUserId?: (req: Request) => Promise<string | null>,
): Promise<string | null> {
  if (!getAuthUserId) return null
  return getAuthUserId(req).catch(() => null)
}

async function resolveActorUserId(
  req: Request,
  env: ApiEnv,
  getAuthUserId?: (req: Request) => Promise<string | null>,
): Promise<string | null> {
  const authUser = await resolveAuthOnlyUserId(req, getAuthUserId)
  if (authUser) return authUser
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
  const rateLimiter = deps.rateLimiter ?? new InMemoryRateLimiterStore()

  app.get('/api/stages/:stageId/lore', (c) => {
    const stageId = c.req.param('stageId')
    return c.json({ lore: getPublicStageLore(stageId) })
  })

  app.get('/api/billing/catalog', async (c) => {
    const detectedRegion = extractClientRegion(c.req.raw, {
      proxySecret: deps.env.INTERNAL_PROXY_SECRET,
      isProd: deps.env.NODE_ENV === 'production',
    })
    const pricingTier = resolvePricingTier(detectedRegion)
    const queryCurrency = c.req.query('currency')
    const defaultCurrency = detectedRegion ? resolveDefaultCurrencyForRegion(detectedRegion) : 'thb'
    const currencyParsed = BillingCurrency.safeParse(queryCurrency ?? defaultCurrency)
    const currency = currencyParsed.success ? currencyParsed.data : defaultCurrency
    const userId = await resolveActorUserId(c.req.raw, deps.env, deps.getAuthUserId)
    const wallet = userId ? await walletStore.getOrInitWallet(userId) : null
    const stripeConfigured = Boolean(deps.env.STRIPE_SECRET_KEY)

    return c.json({
      currency,
      detectedRegion,
      pricingTier,
      stripeConfigured,
      costs: COIN_COSTS,
      promoCap: MAX_PROMO_BALANCE,
      dailyFreeQuotas: {
        soloAiTurns: FREE_SOLO_AI_TURNS_PER_DAY,
      },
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
          stripeConfigured && (!pack.firstTimeOnly || (wallet ? wallet.firstTopupAvailable : true)),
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
    const userId = await resolveAuthOnlyUserId(c.req.raw, deps.getAuthUserId)
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')
    const result = await walletStore.claimDailyCheckin(userId)
    return c.json(result)
  })

  app.post('/api/billing/pass-daily', async (c) => {
    const userId = await resolveAuthOnlyUserId(c.req.raw, deps.getAuthUserId)
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')
    const result = await walletStore.claimPassDaily(userId)
    return c.json(result)
  })

  app.post('/api/billing/redeem-code', async (c) => {
    const userId = await resolveAuthOnlyUserId(c.req.raw, deps.getAuthUserId)
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')
    const promoVerdict = await rateLimiter.consume('billing-promo', userId, 6, 60_000)
    if (!promoVerdict.allowed) {
      throw new AppError(429, 'RATE_LIMITED', undefined, rateLimitHeaders(promoVerdict))
    }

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
    if (deps.spendLimiter) {
      if (!deps.spendLimiter.allow(userId))
        throw new AppError(429, 'RATE_LIMITED', undefined, { 'Retry-After': '60' })
    } else {
      await enforceLimit(rateLimiter, 'billing-spend', userId, 60, 60_000)
    }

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
    if (parsed.data.action === 'live_voice_12s' && parsed.data.refId && deps.liveMeterLeases) {
      await deps.liveMeterLeases.grant(parsed.data.refId, userId, LIVEKIT_METER_LEASE_TTL_SECONDS)
    }
    return c.json({
      ok: true,
      spent: amount,
      alreadyProcessed: result.alreadyProcessed,
      wallet: result.wallet,
    })
  })

  app.post('/api/billing/checkout', async (c) => {
    const userId = await resolveAuthOnlyUserId(c.req.raw, deps.getAuthUserId)
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')
    if (deps.checkoutLimiter) {
      if (!deps.checkoutLimiter.allow(userId))
        throw new AppError(429, 'RATE_LIMITED', undefined, { 'Retry-After': '60' })
    } else {
      await enforceLimit(rateLimiter, 'billing-checkout', userId, 10, 60_000)
    }
    if (!deps.env.STRIPE_SECRET_KEY) throw new AppError(503, 'INTERNAL_ERROR')

    const rawBody = await c.req.json().catch(() => null)
    const parsed = CheckoutRequestSchema.safeParse(rawBody)
    if (!parsed.success) throw new AppError(400, 'BAD_REQUEST')

    const pack = getCoinPack(parsed.data.packId)
    const wallet = await walletStore.getOrInitWallet(userId)
    if ((pack.firstTimeOnly && !wallet.firstTopupAvailable) || !isStepUp(wallet, pack.id)) {
      throw new AppError(409, 'QUOTA_EXCEEDED')
    }

    const baseOrigin = deps.env.APP_ORIGIN
    const returnPath = parsed.data.returnPath ?? '/'
    const sep = returnPath.includes('?') ? '&' : '?'
    const successUrl = `${baseOrigin}${returnPath}${sep}topup=success&pack=${pack.id}`
    const cancelUrl = `${baseOrigin}${returnPath}${sep}topup=cancel`

    const session = await createCheckout(
      { secretKey: deps.env.STRIPE_SECRET_KEY, fetchFn: deps.fetchFn },
      {
        pack,
        name: nameOf(pack, parsed.data.locale),
        currency: parsed.data.currency,
        userId,
        successUrl,
        cancelUrl,
        once: c.req.header('x-idempotency-key') ?? undefined,
      },
    )

    return c.json({
      sessionId: session.id,
      checkoutUrl: session.url,
      packId: pack.id,
      currency: parsed.data.currency,
      paymentMethods: resolveCheckoutPaymentMethods(pack, parsed.data.currency),
    })
  })

  app.post('/api/billing/membership', async (c) => {
    const userId = await resolveAuthOnlyUserId(c.req.raw, deps.getAuthUserId)
    if (!userId) throw new AppError(401, 'UNAUTHORIZED')
    if (deps.checkoutLimiter) {
      if (!deps.checkoutLimiter.allow(userId))
        throw new AppError(429, 'RATE_LIMITED', undefined, { 'Retry-After': '60' })
    } else {
      await enforceLimit(rateLimiter, 'billing-checkout', userId, 10, 60_000)
    }
    if (!deps.env.STRIPE_SECRET_KEY) throw new AppError(503, 'INTERNAL_ERROR')
    const url = await openMembershipPage(
      { secretKey: deps.env.STRIPE_SECRET_KEY, fetchFn: deps.fetchFn },
      userId,
      `${deps.env.APP_ORIGIN}/settings?tab=plan`,
    )
    if (!url) throw new AppError(404, 'NOT_FOUND')
    return c.json({ url })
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
          parent?: {
            subscription_details?: { metadata?: Record<string, string | undefined> | null } | null
          } | null
        }
      }
    }

    if (!event.id || !event.type) throw new AppError(400, 'BAD_REQUEST')
    const obj = event.data?.object
    const meta = {
      ...(obj?.parent?.subscription_details?.metadata ?? {}),
      ...(obj?.metadata ?? {}),
    }

    const parsedPack = PackId.safeParse(meta.pack_id)
    const userId = meta.user_id ?? obj?.client_reference_id ?? null
    if (userId && parsedPack.success) {
      const pack = getCoinPack(parsedPack.data)
      // A membership is credited per paid invoice: the first one arrives next to the finished checkout.
      const isPaid =
        pack.mode === 'subscription'
          ? event.type === 'invoice.paid'
          : (event.type === 'checkout.session.completed' && obj?.payment_status === 'paid') ||
            event.type === 'checkout.session.async_payment_succeeded'
      if (isPaid) {
        const result = await walletStore.creditCoins({
          userId,
          paidDelta: pack.coins,
          reason: `stripe:${pack.id}`,
          idempotencyKey: `stripe:${event.id}`,
          refId: obj?.id ?? event.id,
          markFirstTopupClaimed: pack.firstTimeOnly,
          ...(pack.firstTimeOnly && { firstTopupBaseCoins: pack.baseCoins }),
          ...(pack.id === 'pass_99' && { extendPassDays: PAID_DAYS }),
          ...(pack.id === 'creator_299' && { extendCreatorDays: PAID_DAYS }),
          vipPointsDelta: pack.vipPoints,
        })
        // Also when it was credited before: a try that broke off here is sent again.
        if (pack.id === 'creator_299' && deps.env.STRIPE_SECRET_KEY)
          await endMemberships(
            { secretKey: deps.env.STRIPE_SECRET_KEY, fetchFn: deps.fetchFn },
            userId,
            pack.id,
          )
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
