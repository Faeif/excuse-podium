import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { Locale, mailboxOf } from '@ep/contracts'
import { z } from 'zod'
import { normalizePromoCode } from './storyFormat.ts'

export const WELCOME_PROMO_COINS = 30
/** Coins for the story AI that everyone gets once. Keep in step with migration 007. */
export const AI_TRIAL_COINS = 20
/** Hard ceiling on promotional play-bonus balance to prevent infinite check-in/promo hoarding. */
export const MAX_PROMO_BALANCE = 80
/** A hold this old belongs to an answer that never got to its end, so it is given back. */
export const LOST_HOLD_MS = 15 * 60_000
export const DAILY_CHECKIN_COINS = 5
export const DAY7_STREAK_BONUS_COINS = 20
export const PASS_DAILY_BONUS_COINS = 15
export const PROMO_COINS_TTL_DAYS = 7
export const VIP_ACTIVE_DAYS = 30
export const VIP_RENEW_MIN_POINTS = 39
export const FREE_SOLO_AI_TURNS_PER_DAY = 5

export const COIN_COSTS = {
  liveVoiceTick12s: 3,
  liveVoicePerMin: 15,
  voiceNote: 3,
  voiceClone: 50,
  soloAi: 2,
  storyTranslate: 8,
} as const

/** One-way keyed HMAC of a normalized mailbox (strips Gmail dots and +aliases). Stores zero PII. */
export function hashNormalizedMailbox(email: string, secret: string): string {
  return createHmac('sha256', secret)
    .update(`grant:${mailboxOf(email)}`)
    .digest('hex')
}

/** Room-scoped anonymous guest players never receive free welcome/trial coins (prevents multi-room farming). */
export function isAnonymousWalletUser(userId: string): boolean {
  return userId.startsWith('player:')
}

/**
 * Adds promotional play-bonus coins with a hard wallet cap and non-rolling expiry:
 * if unexpired promo coins already exist, keep their earlier expiry instead of extending them forever.
 */
export function applyPromoGrant(params: {
  currentPromo: number
  currentExpiresAtMs: number | null
  grant: number
  nowMs: number
  ttlDays?: number
  cap?: number
  bypassCap?: boolean
}): { nextPromo: number; actualAward: number; nextExpiresAtMs: number | null } {
  const grant = Math.max(0, Math.floor(params.grant))
  if (grant <= 0) {
    return {
      nextPromo: params.currentPromo,
      actualAward: 0,
      nextExpiresAtMs: params.currentExpiresAtMs,
    }
  }
  const effectiveCap = params.bypassCap
    ? Number.MAX_SAFE_INTEGER
    : (params.cap ?? MAX_PROMO_BALANCE)
  const nextPromo = Math.min(effectiveCap, params.currentPromo + grant)
  const actualAward = Math.max(0, nextPromo - params.currentPromo)
  const hasActiveWindow =
    params.currentPromo > 0 &&
    params.currentExpiresAtMs !== null &&
    params.currentExpiresAtMs > params.nowMs
  const freshExpiresAtMs = params.nowMs + (params.ttlDays ?? PROMO_COINS_TTL_DAYS) * 86_400_000
  const nextExpiresAtMs =
    nextPromo > 0 ? (hasActiveWindow ? params.currentExpiresAtMs : freshExpiresAtMs) : null
  return { nextPromo, actualAward, nextExpiresAtMs }
}

export const BillingCurrency = z.enum(['thb', 'usd'])
export type BillingCurrency = z.infer<typeof BillingCurrency>

export const PackId = z.enum([
  'first_topup_29',
  'mic_39',
  'smooth_79',
  'legend_149',
  'showrunner_299',
  'mogul_599',
  'pass_99',
  'creator_299',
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
  vipPoints: number
  unlocksVipLevel: number | null
  dailyBonusCoins: number
  assetId: string
  mode: 'payment' | 'subscription'
  firstTimeOnly: boolean
  promptpayOnlyThb: boolean
  popular: boolean
  bestValue: boolean
}

export const COIN_PACKS: readonly CoinPackSpec[] = [
  {
    id: 'first_topup_29',
    coins: 300,
    baseCoins: 150,
    bonusPct: 100,
    liveMinutes: 20,
    thbAmount: 29,
    usdAmount: 0.99,
    vipPoints: 29,
    unlocksVipLevel: null,
    dailyBonusCoins: 0,
    assetId: 'coin.pass-99',
    mode: 'payment',
    firstTimeOnly: true,
    promptpayOnlyThb: true,
    popular: false,
    bestValue: false,
  },
  {
    id: 'mic_39',
    coins: 200,
    baseCoins: 200,
    bonusPct: 0,
    liveMinutes: 13,
    thbAmount: 39,
    usdAmount: 1.29,
    vipPoints: 39,
    unlocksVipLevel: null,
    dailyBonusCoins: 0,
    assetId: 'coin.mic-39',
    mode: 'payment',
    firstTimeOnly: false,
    promptpayOnlyThb: true,
    popular: false,
    bestValue: false,
  },
  {
    id: 'smooth_79',
    coins: 440,
    baseCoins: 400,
    bonusPct: 10,
    liveMinutes: 29,
    thbAmount: 79,
    usdAmount: 2.49,
    vipPoints: 79,
    unlocksVipLevel: 1,
    dailyBonusCoins: 0,
    assetId: 'coin.smooth-79',
    mode: 'payment',
    firstTimeOnly: false,
    promptpayOnlyThb: true,
    popular: false,
    bestValue: false,
  },
  {
    id: 'legend_149',
    coins: 950,
    baseCoins: 760,
    bonusPct: 25,
    liveMinutes: 63,
    thbAmount: 149,
    usdAmount: 4.99,
    vipPoints: 149,
    unlocksVipLevel: 2,
    dailyBonusCoins: 0,
    assetId: 'coin.legend-149',
    mode: 'payment',
    firstTimeOnly: false,
    promptpayOnlyThb: false,
    popular: true,
    bestValue: false,
  },
  {
    id: 'showrunner_299',
    coins: 2150,
    baseCoins: 1530,
    bonusPct: 40,
    liveMinutes: 143,
    thbAmount: 299,
    usdAmount: 9.99,
    vipPoints: 299,
    unlocksVipLevel: 3,
    dailyBonusCoins: 0,
    assetId: 'coin.showrunner-299',
    mode: 'payment',
    firstTimeOnly: false,
    promptpayOnlyThb: false,
    popular: false,
    bestValue: false,
  },
  {
    id: 'mogul_599',
    coins: 4750,
    baseCoins: 3060,
    bonusPct: 55,
    liveMinutes: 316,
    thbAmount: 599,
    usdAmount: 19.99,
    vipPoints: 599,
    unlocksVipLevel: 4,
    dailyBonusCoins: 0,
    assetId: 'coin.mogul-599',
    mode: 'payment',
    firstTimeOnly: false,
    promptpayOnlyThb: false,
    popular: false,
    bestValue: true,
  },
  {
    id: 'pass_99',
    coins: 300,
    baseCoins: 300,
    bonusPct: 150,
    liveMinutes: 50,
    thbAmount: 99,
    usdAmount: 3.49,
    vipPoints: 99,
    unlocksVipLevel: 1,
    dailyBonusCoins: PASS_DAILY_BONUS_COINS,
    assetId: 'coin.pass-99',
    mode: 'subscription',
    firstTimeOnly: false,
    promptpayOnlyThb: false,
    popular: false,
    bestValue: false,
  },
  {
    id: 'creator_299',
    coins: 1000,
    baseCoins: 1000,
    bonusPct: 0,
    liveMinutes: 66,
    thbAmount: 299,
    usdAmount: 9.99,
    vipPoints: 299,
    unlocksVipLevel: 3,
    dailyBonusCoins: 0,
    assetId: 'coin.showrunner-299',
    mode: 'subscription',
    firstTimeOnly: false,
    promptpayOnlyThb: false,
    popular: false,
    bestValue: false,
  },
] as const

export interface VipTierSpec {
  level: number
  minPoints: number
  badgeAssetId: string | null
  rankUpBonusCoins: number
  freeCloneGrant: number
  maxClonedVoices: number
  directorNotesMax: number
  activeVoiceNoteCost: number
  activeVoiceCloneCost: number
  activeCheckinBonusPct: number
  activeProAudioTags: boolean
}

export const VIP_TIERS: readonly VipTierSpec[] = [
  {
    level: 0,
    minPoints: 0,
    badgeAssetId: null,
    rankUpBonusCoins: 0,
    freeCloneGrant: 0,
    maxClonedVoices: 2,
    directorNotesMax: 6,
    activeVoiceNoteCost: COIN_COSTS.voiceNote,
    activeVoiceCloneCost: COIN_COSTS.voiceClone,
    activeCheckinBonusPct: 0,
    activeProAudioTags: false,
  },
  {
    level: 1,
    minPoints: 79,
    badgeAssetId: 'vip.lv1-bronze',
    rankUpBonusCoins: 20,
    freeCloneGrant: 0,
    maxClonedVoices: 2,
    directorNotesMax: 6,
    activeVoiceNoteCost: 1,
    activeVoiceCloneCost: 50,
    activeCheckinBonusPct: 0,
    activeProAudioTags: false,
  },
  {
    level: 2,
    minPoints: 149,
    badgeAssetId: 'vip.lv2-silver',
    rankUpBonusCoins: 30,
    freeCloneGrant: 0,
    maxClonedVoices: 3,
    directorNotesMax: 6,
    activeVoiceNoteCost: 1,
    activeVoiceCloneCost: 35,
    activeCheckinBonusPct: 0,
    activeProAudioTags: false,
  },
  {
    level: 3,
    minPoints: 299,
    badgeAssetId: 'vip.lv3-gold',
    rankUpBonusCoins: 50,
    freeCloneGrant: 1,
    maxClonedVoices: 5,
    directorNotesMax: 10,
    activeVoiceNoteCost: 1,
    activeVoiceCloneCost: 35,
    activeCheckinBonusPct: 25,
    activeProAudioTags: true,
  },
  {
    level: 4,
    minPoints: 599,
    badgeAssetId: 'vip.lv4-platinum',
    rankUpBonusCoins: 80,
    freeCloneGrant: 1,
    maxClonedVoices: 8,
    directorNotesMax: 10,
    activeVoiceNoteCost: 1,
    activeVoiceCloneCost: 35,
    activeCheckinBonusPct: 50,
    activeProAudioTags: true,
  },
  {
    level: 5,
    minPoints: 1499,
    badgeAssetId: 'vip.lv5-diamond',
    rankUpBonusCoins: 150,
    freeCloneGrant: 0,
    maxClonedVoices: 12,
    directorNotesMax: 12,
    activeVoiceNoteCost: 1,
    activeVoiceCloneCost: 25,
    activeCheckinBonusPct: 50,
    activeProAudioTags: true,
  },
  {
    level: 6,
    minPoints: 2999,
    badgeAssetId: 'vip.lv6-legend',
    rankUpBonusCoins: 300,
    freeCloneGrant: 1,
    maxClonedVoices: 20,
    directorNotesMax: 15,
    activeVoiceNoteCost: 1,
    activeVoiceCloneCost: 25,
    activeCheckinBonusPct: 50,
    activeProAudioTags: true,
  },
] as const

const BASE_VIP_TIER: VipTierSpec = {
  level: 0,
  minPoints: 0,
  badgeAssetId: null,
  rankUpBonusCoins: 0,
  freeCloneGrant: 0,
  maxClonedVoices: 2,
  directorNotesMax: 6,
  activeVoiceNoteCost: COIN_COSTS.voiceNote,
  activeVoiceCloneCost: COIN_COSTS.voiceClone,
  activeCheckinBonusPct: 0,
  activeProAudioTags: false,
}

export function getVipTier(level: number): VipTierSpec {
  const clamped = Math.max(0, Math.min(VIP_TIERS.length - 1, Math.floor(level)))
  return VIP_TIERS[clamped] ?? BASE_VIP_TIER
}

export function computeVipLevel(lifetimePoints: number): number {
  let matched = 0
  for (const tier of VIP_TIERS) {
    if (lifetimePoints >= tier.minPoints) matched = tier.level
  }
  return matched
}

export interface EffectiveVipPerks {
  maxClonedVoices: number
  directorNotesMax: number
  voiceNoteCost: number
  voiceCloneCost: number
  checkinBonusPct: number
  proAudioTags: boolean
}

export function resolveEffectiveVipPerks(vipLevel: number, isActive: boolean): EffectiveVipPerks {
  const tier = getVipTier(vipLevel)
  const base = BASE_VIP_TIER
  return {
    maxClonedVoices: tier.maxClonedVoices,
    directorNotesMax: tier.directorNotesMax,
    voiceNoteCost: isActive ? tier.activeVoiceNoteCost : base.activeVoiceNoteCost,
    voiceCloneCost: isActive ? tier.activeVoiceCloneCost : base.activeVoiceCloneCost,
    checkinBonusPct: isActive ? tier.activeCheckinBonusPct : 0,
    proAudioTags: isActive ? tier.activeProAudioTags : false,
  }
}

export function getCoinPack(id: PackId): CoinPackSpec {
  const found = COIN_PACKS.find((p) => p.id === id)
  if (!found) throw new Error(`Unknown pack: ${id}`)
  return found
}

/**
 * Stripe Thailand fee guard:
 * - Domestic card fee is 3.65% + 10 THB (+7% VAT = 11.83 THB on small packs!)
 * - PromptPay fee is 1.65% (+7% VAT = 1.77% flat!)
 * Therefore THB packs below 149 THB MUST use PromptPay only.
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
  deltaAiTrial?: number
  reason: string
  refId: string | null
  createdAt: string
}

export interface WalletVipView {
  level: number
  lifetimePoints: number
  nextLevelPoints: number | null
  activeUntil: string | null
  isActive: boolean
  freeVoiceClonesRemaining: number
  canClaimPassDaily: boolean
  perks: EffectiveVipPerks
}

export interface WalletSnapshot {
  userId: string
  paidBalance: number
  promoBalance: number
  totalBalance: number
  /** Left of the coins to try the story AI with. They pay for nothing else. */
  aiTrialBalance: number
  liveMinutesRemaining: number
  promoExpiresAt: string | null
  canClaimDaily: boolean
  checkinStreak: number
  firstTopupAvailable: boolean
  passActiveUntil: string | null
  creatorActiveUntil: string | null
  vip: WalletVipView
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
  spentPaid?: number
  spentPromo?: number
  wallet: WalletSnapshot
}

export interface CreditCoinsInput {
  userId: string
  paidDelta?: number
  promoDelta?: number
  promoTtlDays?: number
  /** Refunds restore exact spent promo coins without clipping against MAX_PROMO_BALANCE. */
  isRefund?: boolean
  reason: string
  idempotencyKey: string
  refId?: string | null
  markFirstTopupClaimed?: boolean
  /** If a concurrent second first-topup checkout arrives after the first already claimed x2, credit base coins only. */
  firstTopupBaseCoins?: number
  extendPassDays?: number
  extendCreatorDays?: number
  vipPointsDelta?: number
}

export interface DailyCheckinResult {
  claimed: boolean
  coinsAwarded: number
  streak: number
  isDay7Bonus: boolean
  wallet: WalletSnapshot
}

export interface PassDailyClaimResult {
  claimed: boolean
  coinsAwarded: number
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

/** Coins set aside while the AI works: how many came from where. */
export interface AiHold {
  trial: number
  paid: number
}
const takeFrom = (trial: number, paid: number, amount: number): AiHold => {
  const fromTrial = Math.min(trial, amount)
  return { trial: fromTrial, paid: Math.min(paid, amount - fromTrial) }
}
/** The coins to try with go first, then bought ones. Coins that were given away stay for playing. */
export const holdFor = (
  { aiTrialBalance, paidBalance }: Pick<WalletSnapshot, 'aiTrialBalance' | 'paidBalance'>,
  most: number,
): AiHold => takeFrom(aiTrialBalance, paidBalance, Math.max(0, Math.floor(most)))
export const usedOf = (hold: AiHold, used: number): AiHold =>
  takeFrom(hold.trial, hold.paid, Math.max(0, Math.ceil(used)))

export interface WalletStore {
  /** Sets aside up to `most` coins for the AI. Says how many there were. */
  holdAiCoins(userId: string, key: string, most: number, now?: Date): Promise<number>
  /** Pays for what was used and gives the rest back. Doing it twice changes nothing. */
  settleAiCoins(
    userId: string,
    key: string,
    used: number,
    spentOn?: 'story_chat' | 'picture' | 'clip',
    now?: Date,
  ): Promise<void>
  getOrInitWallet(userId: string, now?: Date): Promise<WalletSnapshot>
  claimDailyCheckin(userId: string, now?: Date): Promise<DailyCheckinResult>
  claimPassDaily(userId: string, now?: Date): Promise<PassDailyClaimResult>
  consumeFreeVoiceCloneSlot(
    userId: string,
    now?: Date,
  ): Promise<{ ok: boolean; wallet: WalletSnapshot }>
  restoreFreeVoiceCloneSlot(userId: string, now?: Date): Promise<WalletSnapshot>
  spendCoins(input: SpendCoinsInput, now?: Date): Promise<SpendCoinsResult>
  creditCoins(
    input: CreditCoinsInput,
    now?: Date,
  ): Promise<{ applied: boolean; wallet: WalletSnapshot }>
  redeemPromoCode(userId: string, rawCode: string, now?: Date): Promise<RedeemPromoResult>
  /** Bought coins from one person to another, once per key. Nothing back when there are too few. */
  giveCoins(gift: CoinGift, now?: Date): Promise<{ paidBalance: number } | null>
}

export interface CoinGift {
  from: string
  to: string
  key: string
  price: number
  /** How much of the price arrives. */
  arrives: number
  refId: string
}

interface MemoryWalletRow {
  userId: string
  paidBalance: number
  promoBalance: number
  aiTrialBalance: number
  promoExpiresAtMs: number | null
  firstTopupClaimed: boolean
  lastCheckinDate: string | null
  checkinStreak: number
  passActiveUntilMs: number | null
  creatorActiveUntilMs: number | null
  lastPassDailyDate: string | null
  lifetimeVipPoints: number
  vipLevel: number
  vipActiveUntilMs: number | null
  freeVoiceClonesRemaining: number
  ledger: WalletLedgerEntry[]
}

export function buildWalletVipView(params: {
  vipLevel: number
  lifetimeVipPoints: number
  vipActiveUntilMs: number | null
  passActiveUntilMs: number | null
  lastPassDailyDate: string | null
  freeVoiceClonesRemaining: number
  now: Date
}): WalletVipView {
  const nowMs = params.now.getTime()
  const passActive = Boolean(params.passActiveUntilMs && params.passActiveUntilMs > nowMs)
  const effectiveActiveMs = Math.max(params.vipActiveUntilMs ?? 0, params.passActiveUntilMs ?? 0)
  const isActive = params.vipLevel > 0 && effectiveActiveMs > nowMs
  const nextTier = VIP_TIERS.find((t) => t.level === params.vipLevel + 1) ?? null
  const today = getBangkokDateKey(params.now)

  return {
    level: params.vipLevel,
    lifetimePoints: params.lifetimeVipPoints,
    nextLevelPoints: nextTier ? nextTier.minPoints : null,
    activeUntil: effectiveActiveMs > nowMs ? new Date(effectiveActiveMs).toISOString() : null,
    isActive,
    freeVoiceClonesRemaining: params.freeVoiceClonesRemaining,
    canClaimPassDaily: passActive && params.lastPassDailyDate !== today,
    perks: resolveEffectiveVipPerks(params.vipLevel, isActive),
  }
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
  private readonly holds = new Map<string, AiHold>()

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
    const isAnon = isAnonymousWalletUser(userId)
    const initialPromo = isAnon ? 0 : WELCOME_PROMO_COINS
    const initialTrial = isAnon ? 0 : AI_TRIAL_COINS
    const expiresAtMs = initialPromo > 0 ? now.getTime() + PROMO_COINS_TTL_DAYS * 86_400_000 : null
    const row: MemoryWalletRow = {
      userId,
      paidBalance: 0,
      promoBalance: initialPromo,
      aiTrialBalance: initialTrial,
      promoExpiresAtMs: expiresAtMs,
      firstTopupClaimed: false,
      lastCheckinDate: null,
      checkinStreak: 0,
      passActiveUntilMs: null,
      creatorActiveUntilMs: null,
      lastPassDailyDate: null,
      lifetimeVipPoints: 0,
      vipLevel: 0,
      vipActiveUntilMs: null,
      freeVoiceClonesRemaining: 0,
      ledger:
        initialPromo > 0
          ? [
              {
                id: randomUUID(),
                deltaPaid: 0,
                deltaPromo: initialPromo,
                reason: 'welcome_trial',
                refId: null,
                createdAt: now.toISOString(),
              },
            ]
          : [],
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
      aiTrialBalance: row.aiTrialBalance,
      liveMinutesRemaining: Math.floor(total / COIN_COSTS.liveVoicePerMin),
      promoExpiresAt: row.promoExpiresAtMs ? new Date(row.promoExpiresAtMs).toISOString() : null,
      canClaimDaily: row.lastCheckinDate !== today,
      checkinStreak: row.checkinStreak,
      firstTopupAvailable: !row.firstTopupClaimed,
      passActiveUntil:
        row.passActiveUntilMs && row.passActiveUntilMs > now.getTime()
          ? new Date(row.passActiveUntilMs).toISOString()
          : null,
      creatorActiveUntil:
        row.creatorActiveUntilMs && row.creatorActiveUntilMs > now.getTime()
          ? new Date(row.creatorActiveUntilMs).toISOString()
          : null,
      vip: buildWalletVipView({
        vipLevel: row.vipLevel,
        lifetimeVipPoints: row.lifetimeVipPoints,
        vipActiveUntilMs: row.vipActiveUntilMs,
        passActiveUntilMs: row.passActiveUntilMs,
        lastPassDailyDate: row.lastPassDailyDate,
        freeVoiceClonesRemaining: row.freeVoiceClonesRemaining,
        now,
      }),
      recentLedger: row.ledger.slice(0, 12),
    }
  }

  async getOrInitWallet(userId: string, now = new Date()): Promise<WalletSnapshot> {
    const row = this.ensureAccount(userId, now)
    return this.toSnapshot(row, now)
  }

  async holdAiCoins(userId: string, key: string, most: number, now = new Date()): Promise<number> {
    const row = this.ensureAccount(userId, now)
    const hold = holdFor(row, most)
    row.aiTrialBalance -= hold.trial
    row.paidBalance -= hold.paid
    this.holds.set(key, hold)
    return hold.trial + hold.paid
  }

  async settleAiCoins(
    userId: string,
    key: string,
    used: number,
    _spentOn: 'story_chat' | 'picture' | 'clip' = 'story_chat',
    now = new Date(),
  ): Promise<void> {
    const hold = this.holds.get(key)
    if (!hold) return
    this.holds.delete(key)
    const row = this.ensureAccount(userId, now)
    const spent = usedOf(hold, used)
    row.aiTrialBalance += hold.trial - spent.trial
    row.paidBalance += hold.paid - spent.paid
  }

  async giveCoins({ from, to, key, price, arrives }: CoinGift, now = new Date()) {
    const giver = this.ensureAccount(from, now)
    if (!this.seenKeys.has(`gift:${from}:${key}`)) {
      if (giver.paidBalance < price) return null
      this.seenKeys.add(`gift:${from}:${key}`)
      giver.paidBalance -= price
      this.ensureAccount(to, now).paidBalance += arrives
    }
    return { paidBalance: giver.paidBalance }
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
    const baseAward = DAILY_CHECKIN_COINS + (isDay7Bonus ? DAY7_STREAK_BONUS_COINS : 0)
    const snapBefore = this.toSnapshot(row, now)
    const bonusPct = snapBefore.vip.perks.checkinBonusPct
    const award = Math.round(baseAward * (1 + bonusPct / 100))

    const grant = applyPromoGrant({
      currentPromo: row.promoBalance,
      currentExpiresAtMs: row.promoExpiresAtMs,
      grant: award,
      nowMs: now.getTime(),
    })

    this.seenKeys.add(idemKey)
    row.promoBalance = grant.nextPromo
    row.promoExpiresAtMs = grant.nextExpiresAtMs
    row.lastCheckinDate = today
    row.checkinStreak = nextStreak
    row.ledger.unshift({
      id: randomUUID(),
      deltaPaid: 0,
      deltaPromo: grant.actualAward,
      reason: isDay7Bonus ? 'daily_checkin_day7' : 'daily_checkin',
      refId: today,
      createdAt: now.toISOString(),
    })
    return {
      claimed: true,
      coinsAwarded: grant.actualAward,
      streak: nextStreak,
      isDay7Bonus,
      wallet: this.toSnapshot(row, now),
    }
  }

  async claimPassDaily(userId: string, now = new Date()): Promise<PassDailyClaimResult> {
    const row = this.ensureAccount(userId, now)
    const today = getBangkokDateKey(now)
    const passActive = Boolean(row.passActiveUntilMs && row.passActiveUntilMs > now.getTime())
    const idemKey = `pass_daily:${userId}:${today}`
    if (!passActive || row.lastPassDailyDate === today || this.seenKeys.has(idemKey)) {
      return { claimed: false, coinsAwarded: 0, wallet: this.toSnapshot(row, now) }
    }
    this.seenKeys.add(idemKey)
    row.paidBalance += PASS_DAILY_BONUS_COINS
    row.lastPassDailyDate = today
    row.ledger.unshift({
      id: randomUUID(),
      deltaPaid: PASS_DAILY_BONUS_COINS,
      deltaPromo: 0,
      reason: 'pass_daily_bonus',
      refId: today,
      createdAt: now.toISOString(),
    })
    return {
      claimed: true,
      coinsAwarded: PASS_DAILY_BONUS_COINS,
      wallet: this.toSnapshot(row, now),
    }
  }

  async consumeFreeVoiceCloneSlot(
    userId: string,
    now = new Date(),
  ): Promise<{ ok: boolean; wallet: WalletSnapshot }> {
    const row = this.ensureAccount(userId, now)
    if (row.freeVoiceClonesRemaining <= 0) {
      return { ok: false, wallet: this.toSnapshot(row, now) }
    }
    row.freeVoiceClonesRemaining -= 1
    return { ok: true, wallet: this.toSnapshot(row, now) }
  }

  async restoreFreeVoiceCloneSlot(userId: string, now = new Date()): Promise<WalletSnapshot> {
    const row = this.ensureAccount(userId, now)
    row.freeVoiceClonesRemaining += 1
    return this.toSnapshot(row, now)
  }

  async spendCoins(input: SpendCoinsInput, now = new Date()): Promise<SpendCoinsResult> {
    const row = this.ensureAccount(input.userId, now)
    if (this.seenKeys.has(input.idempotencyKey)) {
      return {
        ok: true,
        alreadyProcessed: true,
        spentPaid: 0,
        spentPromo: 0,
        wallet: this.toSnapshot(row, now),
      }
    }
    const amount = Math.max(0, Math.floor(input.amount))
    const total = row.paidBalance + row.promoBalance
    if (total < amount) {
      return {
        ok: false,
        alreadyProcessed: false,
        spentPaid: 0,
        spentPromo: 0,
        wallet: this.toSnapshot(row, now),
      }
    }
    const fromPromo = Math.min(row.promoBalance, amount)
    const fromPaid = amount - fromPromo
    row.promoBalance -= fromPromo
    row.paidBalance -= fromPaid
    if (row.promoBalance === 0) row.promoExpiresAtMs = null
    this.seenKeys.add(input.idempotencyKey)
    row.ledger.unshift({
      id: randomUUID(),
      deltaPaid: -fromPaid,
      deltaPromo: -fromPromo,
      reason: input.reason,
      refId: input.refId ?? null,
      createdAt: now.toISOString(),
    })
    return {
      ok: true,
      alreadyProcessed: false,
      spentPaid: fromPaid,
      spentPromo: fromPromo,
      wallet: this.toSnapshot(row, now),
    }
  }

  async creditCoins(
    input: CreditCoinsInput,
    now = new Date(),
  ): Promise<{ applied: boolean; wallet: WalletSnapshot }> {
    const row = this.ensureAccount(input.userId, now)
    if (this.seenKeys.has(input.idempotencyKey)) {
      return { applied: false, wallet: this.toSnapshot(row, now) }
    }
    const rawPaidDelta = Math.max(0, Math.floor(input.paidDelta ?? 0))
    const paidDelta =
      input.markFirstTopupClaimed &&
      row.firstTopupClaimed &&
      input.firstTopupBaseCoins !== undefined
        ? Math.min(rawPaidDelta, Math.max(0, Math.floor(input.firstTopupBaseCoins)))
        : rawPaidDelta
    const promoDelta = Math.max(0, Math.floor(input.promoDelta ?? 0))
    row.paidBalance += paidDelta
    const grant = applyPromoGrant({
      currentPromo: row.promoBalance,
      currentExpiresAtMs: row.promoExpiresAtMs,
      grant: promoDelta,
      nowMs: now.getTime(),
      ...(input.promoTtlDays !== undefined && { ttlDays: input.promoTtlDays }),
      bypassCap: Boolean(input.isRefund),
    })
    if (promoDelta > 0) {
      row.promoBalance = grant.nextPromo
      row.promoExpiresAtMs = grant.nextExpiresAtMs
    }
    if (input.markFirstTopupClaimed) {
      row.firstTopupClaimed = true
    }
    if (input.extendPassDays && input.extendPassDays > 0) {
      const baseMs = Math.max(now.getTime(), row.passActiveUntilMs ?? 0)
      row.passActiveUntilMs = baseMs + input.extendPassDays * 86_400_000
    }
    if (input.extendCreatorDays) {
      const baseMs = Math.max(now.getTime(), row.creatorActiveUntilMs ?? 0)
      row.creatorActiveUntilMs = baseMs + input.extendCreatorDays * 86_400_000
    }
    this.seenKeys.add(input.idempotencyKey)
    row.ledger.unshift({
      id: randomUUID(),
      deltaPaid: paidDelta,
      deltaPromo: grant.actualAward,
      reason: input.reason,
      refId: input.refId ?? null,
      createdAt: now.toISOString(),
    })

    const vipDelta = Math.max(0, Math.floor(input.vipPointsDelta ?? 0))
    if (vipDelta > 0) {
      const prevLevel = row.vipLevel
      row.lifetimeVipPoints += vipDelta
      const nextLevel = computeVipLevel(row.lifetimeVipPoints)
      row.vipLevel = nextLevel

      if (vipDelta >= VIP_RENEW_MIN_POINTS && nextLevel > 0) {
        const baseActiveMs = Math.max(now.getTime(), row.vipActiveUntilMs ?? 0)
        row.vipActiveUntilMs = baseActiveMs + VIP_ACTIVE_DAYS * 86_400_000
      }

      for (let lvl = prevLevel + 1; lvl <= nextLevel; lvl++) {
        const tier = getVipTier(lvl)
        if (tier.freeCloneGrant > 0) {
          row.freeVoiceClonesRemaining += tier.freeCloneGrant
        }
        if (tier.rankUpBonusCoins > 0) {
          row.paidBalance += tier.rankUpBonusCoins
          row.ledger.unshift({
            id: randomUUID(),
            deltaPaid: tier.rankUpBonusCoins,
            deltaPromo: 0,
            reason: `vip_rank_up:lv${lvl}`,
            refId: `lv${lvl}`,
            createdAt: now.toISOString(),
          })
        }
      }
    }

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
    const beforePromo = row.promoBalance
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
    const awarded = Math.max(0, credited.wallet.promoBalance - beforePromo)
    return { status: 'redeemed', code, coinsAwarded: awarded, wallet: credited.wallet }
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

export const CheckoutRequestSchema = z
  .object({
    packId: PackId,
    currency: BillingCurrency.default('thb'),
    /** What the buyer reads, whichever money they pay in. */
    locale: Locale.default('th'),
    returnPath: z
      .string()
      .trim()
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
    action: z.enum(['live_voice_12s', 'voice_note', 'voice_clone']),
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
    case 'voice_clone':
      return COIN_COSTS.voiceClone
  }
}
