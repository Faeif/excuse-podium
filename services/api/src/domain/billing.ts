import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { normalizePromoCode } from './storyFormat.ts'

export const WELCOME_PROMO_COINS = 100
export const DAILY_CHECKIN_COINS = 20
export const DAY7_STREAK_BONUS_COINS = 50
export const PROMO_COINS_TTL_DAYS = 7

export const COIN_COSTS = {
  liveVoiceTick12s: 2,
  liveVoicePerMin: 10,
  voiceNote: 2,
  stageGen: 5,
  voiceClone: 50,
  partyGame: 15,
} as const

export const BillingCurrency = z.enum(['thb', 'usd'])
export type BillingCurrency = z.infer<typeof BillingCurrency>

export const PackId = z.enum([
  'first_topup_29',
  'starter_29',
  'party_89',
  'drama_199',
  'podium_pass_129',
])
export type PackId = z.infer<typeof PackId>

export interface CoinPackSpec {
  id: PackId
  coins: number
  baseCoins: number
  bonusPct: number
  liveMinutes: number
  thbAmount: number
  usdAmount: number
  mode: 'payment' | 'subscription'
  firstTimeOnly: boolean
  promptpayOnlyThb: boolean
  popular: boolean
  priceEnvKey:
    | 'STRIPE_PRICE_FIRST_29'
    | 'STRIPE_PRICE_STARTER_29'
    | 'STRIPE_PRICE_PARTY_89'
    | 'STRIPE_PRICE_DRAMA_199'
    | 'STRIPE_PRICE_PASS_129'
}

export const COIN_PACKS: readonly CoinPackSpec[] = [
  {
    id: 'first_topup_29',
    coins: 300,
    baseCoins: 150,
    bonusPct: 100,
    liveMinutes: 30,
    thbAmount: 29,
    usdAmount: 0.99,
    mode: 'payment',
    firstTimeOnly: true,
    promptpayOnlyThb: true,
    popular: false,
    priceEnvKey: 'STRIPE_PRICE_FIRST_29',
  },
  {
    id: 'starter_29',
    coins: 150,
    baseCoins: 150,
    bonusPct: 0,
    liveMinutes: 15,
    thbAmount: 29,
    usdAmount: 1.49,
    mode: 'payment',
    firstTimeOnly: false,
    promptpayOnlyThb: true,
    popular: false,
    priceEnvKey: 'STRIPE_PRICE_STARTER_29',
  },
  {
    id: 'party_89',
    coins: 500,
    baseCoins: 450,
    bonusPct: 11,
    liveMinutes: 50,
    thbAmount: 89,
    usdAmount: 2.99,
    mode: 'payment',
    firstTimeOnly: false,
    promptpayOnlyThb: false,
    popular: true,
    priceEnvKey: 'STRIPE_PRICE_PARTY_89',
  },
  {
    id: 'drama_199',
    coins: 1200,
    baseCoins: 1000,
    bonusPct: 20,
    liveMinutes: 120,
    thbAmount: 199,
    usdAmount: 5.99,
    mode: 'payment',
    firstTimeOnly: false,
    promptpayOnlyThb: false,
    popular: false,
    priceEnvKey: 'STRIPE_PRICE_DRAMA_199',
  },
  {
    id: 'podium_pass_129',
    coins: 800,
    baseCoins: 650,
    bonusPct: 23,
    liveMinutes: 80,
    thbAmount: 129,
    usdAmount: 3.99,
    mode: 'subscription',
    firstTimeOnly: false,
    promptpayOnlyThb: false,
    popular: false,
    priceEnvKey: 'STRIPE_PRICE_PASS_129',
  },
] as const

export function getCoinPack(id: PackId): CoinPackSpec {
  const found = COIN_PACKS.find((p) => p.id === id)
  if (!found) throw new Error(`Unknown pack: ${id}`)
  return found
}

/**
 * Stripe Thailand fee guard:
 * - Domestic card fee is 3.65% + 10 THB (+7% VAT = 11.83 THB on a 29 THB pack = 40.8%!)
 * - PromptPay fee is 1.65% (+7% VAT = 0.51 THB on a 29 THB pack = 1.77%!)
 * Therefore THB packs below 89 THB MUST use PromptPay only.
 */
export function resolveCheckoutPaymentMethods(
  pack: CoinPackSpec,
  currency: BillingCurrency,
): ('promptpay' | 'card')[] {
  if (pack.mode === 'subscription') return ['card']
  if (currency === 'thb') {
    return pack.promptpayOnlyThb ? ['promptpay'] : ['promptpay', 'card']
  }
  return ['card']
}

export function getBangkokDateKey(now = new Date()): string {
  const bkkMs = now.getTime() + 7 * 60 * 60 * 1000
  return new Date(bkkMs).toISOString().slice(0, 10)
}

export function getPreviousBangkokDateKey(now = new Date()): string {
  return getBangkokDateKey(new Date(now.getTime() - 24 * 60 * 60 * 1000))
}

export interface WalletLedgerEntry {
  id: string
  deltaPaid: number
  deltaPromo: number
  reason: string
  refId: string | null
  createdAt: string
}

export interface WalletSnapshot {
  userId: string
  paidBalance: number
  promoBalance: number
  totalBalance: number
  liveMinutesRemaining: number
  promoExpiresAt: string | null
  canClaimDaily: boolean
  checkinStreak: number
  firstTopupAvailable: boolean
  passActiveUntil: string | null
  recentLedger: WalletLedgerEntry[]
}

export interface SpendCoinsInput {
  userId: string
  amount: number
  reason: string
  idempotencyKey: string
  refId?: string | null
}

export interface SpendCoinsResult {
  ok: boolean
  alreadyProcessed: boolean
  wallet: WalletSnapshot
}

export interface CreditCoinsInput {
  userId: string
  paidDelta?: number
  promoDelta?: number
  promoTtlDays?: number
  reason: string
  idempotencyKey: string
  refId?: string | null
  markFirstTopupClaimed?: boolean
  extendPassDays?: number
}

export interface DailyCheckinResult {
  claimed: boolean
  coinsAwarded: number
  streak: number
  isDay7Bonus: boolean
  wallet: WalletSnapshot
}

export interface PromoCodeSpec {
  code: string
  coins: number
  maxRedemptions: number
}

export const DEFAULT_PROMO_CODES: readonly PromoCodeSpec[] = [
  { code: 'R301DEMO', coins: 50, maxRedemptions: 500 },
  { code: 'PSU2026', coins: 50, maxRedemptions: 500 },
  { code: 'PODIUMVIP', coins: 100, maxRedemptions: 100 },
] as const

export interface RedeemPromoResult {
  status: 'redeemed' | 'not_found' | 'already_redeemed' | 'exhausted'
  code: string
  coinsAwarded: number
  wallet: WalletSnapshot | null
}

export interface WalletStore {
  getOrInitWallet(userId: string, now?: Date): Promise<WalletSnapshot>
  claimDailyCheckin(userId: string, now?: Date): Promise<DailyCheckinResult>
  spendCoins(input: SpendCoinsInput, now?: Date): Promise<SpendCoinsResult>
  creditCoins(
    input: CreditCoinsInput,
    now?: Date,
  ): Promise<{ applied: boolean; wallet: WalletSnapshot }>
  redeemPromoCode(userId: string, rawCode: string, now?: Date): Promise<RedeemPromoResult>
}

interface MemoryWalletRow {
  userId: string
  paidBalance: number
  promoBalance: number
  promoExpiresAtMs: number | null
  firstTopupClaimed: boolean
  lastCheckinDate: string | null
  checkinStreak: number
  passActiveUntilMs: number | null
  ledger: WalletLedgerEntry[]
}

export class InMemoryWalletStore implements WalletStore {
  private readonly accounts = new Map<string, MemoryWalletRow>()
  private readonly seenKeys = new Set<string>()
  private readonly promoCodes = new Map<string, { coins: number; maxUses: number; uses: number }>(
    DEFAULT_PROMO_CODES.map((p) => [
      p.code,
      { coins: p.coins, maxUses: p.maxRedemptions, uses: 0 },
    ]),
  )
  private readonly promoRedemptions = new Set<string>()

  private expirePromo(row: MemoryWalletRow, nowMs: number) {
    if (row.promoBalance > 0 && row.promoExpiresAtMs !== null && row.promoExpiresAtMs <= nowMs) {
      row.promoBalance = 0
      row.promoExpiresAtMs = null
    }
  }

  private ensureAccount(userId: string, now: Date): MemoryWalletRow {
    const existing = this.accounts.get(userId)
    if (existing) {
      this.expirePromo(existing, now.getTime())
      return existing
    }
    const expiresAtMs = now.getTime() + PROMO_COINS_TTL_DAYS * 86_400_000
    const row: MemoryWalletRow = {
      userId,
      paidBalance: 0,
      promoBalance: WELCOME_PROMO_COINS,
      promoExpiresAtMs: expiresAtMs,
      firstTopupClaimed: false,
      lastCheckinDate: null,
      checkinStreak: 0,
      passActiveUntilMs: null,
      ledger: [
        {
          id: randomUUID(),
          deltaPaid: 0,
          deltaPromo: WELCOME_PROMO_COINS,
          reason: 'welcome_trial',
          refId: null,
          createdAt: now.toISOString(),
        },
      ],
    }
    this.accounts.set(userId, row)
    this.seenKeys.add(`welcome:${userId}`)
    return row
  }

  private toSnapshot(row: MemoryWalletRow, now: Date): WalletSnapshot {
    this.expirePromo(row, now.getTime())
    const today = getBangkokDateKey(now)
    const total = row.paidBalance + row.promoBalance
    return {
      userId: row.userId,
      paidBalance: row.paidBalance,
      promoBalance: row.promoBalance,
      totalBalance: total,
      liveMinutesRemaining: Math.floor(total / COIN_COSTS.liveVoicePerMin),
      promoExpiresAt: row.promoExpiresAtMs ? new Date(row.promoExpiresAtMs).toISOString() : null,
      canClaimDaily: row.lastCheckinDate !== today,
      checkinStreak: row.checkinStreak,
      firstTopupAvailable: !row.firstTopupClaimed,
      passActiveUntil:
        row.passActiveUntilMs && row.passActiveUntilMs > now.getTime()
          ? new Date(row.passActiveUntilMs).toISOString()
          : null,
      recentLedger: row.ledger.slice(0, 12),
    }
  }

  async getOrInitWallet(userId: string, now = new Date()): Promise<WalletSnapshot> {
    const row = this.ensureAccount(userId, now)
    return this.toSnapshot(row, now)
  }

  async claimDailyCheckin(userId: string, now = new Date()): Promise<DailyCheckinResult> {
    const row = this.ensureAccount(userId, now)
    const today = getBangkokDateKey(now)
    const yesterday = getPreviousBangkokDateKey(now)
    const idemKey = `daily:${userId}:${today}`
    if (row.lastCheckinDate === today || this.seenKeys.has(idemKey)) {
      return {
        claimed: false,
        coinsAwarded: 0,
        streak: row.checkinStreak,
        isDay7Bonus: false,
        wallet: this.toSnapshot(row, now),
      }
    }
    const nextStreak = row.lastCheckinDate === yesterday ? (row.checkinStreak % 7) + 1 : 1
    const isDay7Bonus = nextStreak === 7
    const award = DAILY_CHECKIN_COINS + (isDay7Bonus ? DAY7_STREAK_BONUS_COINS : 0)
    this.seenKeys.add(idemKey)
    row.promoBalance += award
    row.promoExpiresAtMs = now.getTime() + PROMO_COINS_TTL_DAYS * 86_400_000
    row.lastCheckinDate = today
    row.checkinStreak = nextStreak
    row.ledger.unshift({
      id: randomUUID(),
      deltaPaid: 0,
      deltaPromo: award,
      reason: isDay7Bonus ? 'daily_checkin_day7' : 'daily_checkin',
      refId: today,
      createdAt: now.toISOString(),
    })
    return {
      claimed: true,
      coinsAwarded: award,
      streak: nextStreak,
      isDay7Bonus,
      wallet: this.toSnapshot(row, now),
    }
  }

  async spendCoins(input: SpendCoinsInput, now = new Date()): Promise<SpendCoinsResult> {
    const row = this.ensureAccount(input.userId, now)
    if (this.seenKeys.has(input.idempotencyKey)) {
      return { ok: true, alreadyProcessed: true, wallet: this.toSnapshot(row, now) }
    }
    const amount = Math.max(0, Math.floor(input.amount))
    const total = row.paidBalance + row.promoBalance
    if (total < amount) {
      return { ok: false, alreadyProcessed: false, wallet: this.toSnapshot(row, now) }
    }
    const fromPromo = Math.min(row.promoBalance, amount)
    const fromPaid = amount - fromPromo
    row.promoBalance -= fromPromo
    row.paidBalance -= fromPaid
    this.seenKeys.add(input.idempotencyKey)
    row.ledger.unshift({
      id: randomUUID(),
      deltaPaid: -fromPaid,
      deltaPromo: -fromPromo,
      reason: input.reason,
      refId: input.refId ?? null,
      createdAt: now.toISOString(),
    })
    return { ok: true, alreadyProcessed: false, wallet: this.toSnapshot(row, now) }
  }

  async creditCoins(
    input: CreditCoinsInput,
    now = new Date(),
  ): Promise<{ applied: boolean; wallet: WalletSnapshot }> {
    const row = this.ensureAccount(input.userId, now)
    if (this.seenKeys.has(input.idempotencyKey)) {
      return { applied: false, wallet: this.toSnapshot(row, now) }
    }
    const paidDelta = Math.max(0, Math.floor(input.paidDelta ?? 0))
    const promoDelta = Math.max(0, Math.floor(input.promoDelta ?? 0))
    row.paidBalance += paidDelta
    if (promoDelta > 0) {
      row.promoBalance += promoDelta
      row.promoExpiresAtMs =
        now.getTime() + (input.promoTtlDays ?? PROMO_COINS_TTL_DAYS) * 86_400_000
    }
    if (input.markFirstTopupClaimed) {
      row.firstTopupClaimed = true
    }
    if (input.extendPassDays && input.extendPassDays > 0) {
      const baseMs = Math.max(now.getTime(), row.passActiveUntilMs ?? 0)
      row.passActiveUntilMs = baseMs + input.extendPassDays * 86_400_000
    }
    this.seenKeys.add(input.idempotencyKey)
    row.ledger.unshift({
      id: randomUUID(),
      deltaPaid: paidDelta,
      deltaPromo: promoDelta,
      reason: input.reason,
      refId: input.refId ?? null,
      createdAt: now.toISOString(),
    })
    return { applied: true, wallet: this.toSnapshot(row, now) }
  }

  async redeemPromoCode(
    userId: string,
    rawCode: string,
    now = new Date(),
  ): Promise<RedeemPromoResult> {
    const code = normalizePromoCode(rawCode)
    const entry = code ? this.promoCodes.get(code) : undefined
    if (!entry) {
      return { status: 'not_found', code, coinsAwarded: 0, wallet: null }
    }
    const row = this.ensureAccount(userId, now)
    const claimKey = `${code}:${userId}`
    if (this.promoRedemptions.has(claimKey)) {
      return {
        status: 'already_redeemed',
        code,
        coinsAwarded: 0,
        wallet: this.toSnapshot(row, now),
      }
    }
    if (entry.uses >= entry.maxUses) {
      return { status: 'exhausted', code, coinsAwarded: 0, wallet: this.toSnapshot(row, now) }
    }
    entry.uses += 1
    this.promoRedemptions.add(claimKey)
    const credited = await this.creditCoins(
      {
        userId,
        promoDelta: entry.coins,
        reason: `promo_code:${code}`,
        idempotencyKey: `promo_code:${code}:${userId}`,
        refId: code,
      },
      now,
    )
    return { status: 'redeemed', code, coinsAwarded: entry.coins, wallet: credited.wallet }
  }
}

export function verifyStripeWebhookSignature(params: {
  rawBody: string
  signatureHeader: string | undefined
  webhookSecret: string
  nowSeconds?: number
  toleranceSeconds?: number
}): boolean {
  if (!params.signatureHeader || !params.webhookSecret) return false
  const parts = params.signatureHeader.split(',').map((s) => s.trim())
  let timestampStr: string | null = null
  const signatures: string[] = []
  for (const part of parts) {
    const [k, v] = part.split('=')
    if (k === 't' && v) timestampStr = v
    if (k === 'v1' && v) signatures.push(v)
  }
  if (!timestampStr || signatures.length === 0) return false
  const timestamp = Number(timestampStr)
  if (!Number.isFinite(timestamp)) return false
  const nowSec = params.nowSeconds ?? Math.floor(Date.now() / 1000)
  const tolerance = params.toleranceSeconds ?? 300
  if (Math.abs(nowSec - timestamp) > tolerance) return false

  const expectedHex = createHmac('sha256', params.webhookSecret)
    .update(`${timestampStr}.${params.rawBody}`)
    .digest('hex')
  const expectedBuf = Buffer.from(expectedHex, 'hex')

  return signatures.some((sig) => {
    if (!/^[a-f0-9]+$/i.test(sig) || sig.length !== expectedHex.length) return false
    const providedBuf = Buffer.from(sig, 'hex')
    return providedBuf.length === expectedBuf.length && timingSafeEqual(providedBuf, expectedBuf)
  })
}

export interface CreateStripeCheckoutParams {
  stripeSecretKey: string
  priceId: string
  pack: CoinPackSpec
  currency: BillingCurrency
  userId: string
  successUrl: string
  cancelUrl: string
  idempotencyKey?: string
  fetchFn?: typeof fetch
}

export async function createStripeCheckoutSession(
  params: CreateStripeCheckoutParams,
): Promise<{ sessionId: string; checkoutUrl: string }> {
  const doFetch = params.fetchFn ?? fetch
  const methods = resolveCheckoutPaymentMethods(params.pack, params.currency)
  const form = new URLSearchParams()
  form.set('mode', params.pack.mode)
  form.set('currency', params.currency)
  form.set('line_items[0][price]', params.priceId)
  form.set('line_items[0][quantity]', '1')
  form.set('success_url', params.successUrl)
  form.set('cancel_url', params.cancelUrl)
  form.set('client_reference_id', params.userId)
  form.set('metadata[user_id]', params.userId)
  form.set('metadata[pack_id]', params.pack.id)
  form.set('metadata[coins]', String(params.pack.coins))
  methods.forEach((m, idx) => {
    form.set(`payment_method_types[${idx}]`, m)
  })
  if (params.pack.mode === 'subscription') {
    form.set('subscription_data[metadata][user_id]', params.userId)
    form.set('subscription_data[metadata][pack_id]', params.pack.id)
    form.set('subscription_data[metadata][coins]', String(params.pack.coins))
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${params.stripeSecretKey}`,
    'Content-Type': 'application/x-www-form-urlencoded',
  }
  if (params.idempotencyKey) {
    headers['Idempotency-Key'] = params.idempotencyKey
  }

  const res = await doFetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers,
    body: form.toString(),
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    throw new Error(`Stripe checkout creation failed (${res.status}): ${errText.slice(0, 200)}`)
  }
  const json = (await res.json()) as { id?: string; url?: string }
  if (!json.id || !json.url) {
    throw new Error('Stripe checkout response missing id or url')
  }
  return { sessionId: json.id, checkoutUrl: json.url }
}

export const CheckoutRequestSchema = z
  .object({
    packId: PackId,
    currency: BillingCurrency.default('thb'),
    returnPath: z
      .string()
      .trim()
      // '.' allowed: room player tokens are `<payload>.<sig>` and must survive the Stripe round-trip
      .regex(/^\/[a-zA-Z0-9/_?=&%.-]{0,400}$/, 'relative path only')
      .optional(),
  })
  .strict()

export const RedeemPromoRequestSchema = z
  .object({
    code: z.string().trim().min(2).max(32),
  })
  .strict()

export const SpendCoinsRequestSchema = z
  .object({
    action: z.enum(['live_voice_12s', 'voice_note', 'stage_gen', 'voice_clone', 'party_game']),
    idempotencyKey: z.string().trim().min(6).max(120),
    refId: z.string().trim().max(120).optional(),
  })
  .strict()

export function costForSpendAction(
  action: z.infer<typeof SpendCoinsRequestSchema>['action'],
): number {
  switch (action) {
    case 'live_voice_12s':
      return COIN_COSTS.liveVoiceTick12s
    case 'voice_note':
      return COIN_COSTS.voiceNote
    case 'stage_gen':
      return COIN_COSTS.stageGen
    case 'voice_clone':
      return COIN_COSTS.voiceClone
    case 'party_game':
      return COIN_COSTS.partyGame
  }
}
