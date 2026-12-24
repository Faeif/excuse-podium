import { z } from 'zod'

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

const CoinCosts = z.looseObject({ voiceNote: z.number().int().nonnegative() })

export const EffectiveVipPerksSchema = z.object({
  maxClonedVoices: z.number().int(),
  directorNotesMax: z.number().int(),
  voiceNoteCost: z.number().int(),
  voiceCloneCost: z.number().int(),
  checkinBonusPct: z.number().int(),
  proAudioTags: z.boolean(),
})

export const WalletVipViewSchema = z.object({
  level: z.number().int().min(0).max(6),
  lifetimePoints: z.number().int().nonnegative(),
  nextLevelPoints: z.number().int().nullable(),
  activeUntil: z.string().nullable(),
  isActive: z.boolean(),
  freeVoiceClonesRemaining: z.number().int().nonnegative(),
  canClaimPassDaily: z.boolean(),
  perks: EffectiveVipPerksSchema,
})
export type WalletVipView = z.infer<typeof WalletVipViewSchema>

export const WalletView = z.object({
  paidBalance: z.number().int(),
  promoBalance: z.number().int(),
  totalBalance: z.number().int(),
  aiTrialBalance: z.number().int().default(0),
  liveMinutesRemaining: z.number().int(),
  promoExpiresAt: z.string().nullable(),
  canClaimDaily: z.boolean(),
  checkinStreak: z.number().int().min(0).max(7),
  firstTopupAvailable: z.boolean(),
  passActiveUntil: z.string().nullable(),
  vip: WalletVipViewSchema.optional(),
})
export type WalletView = z.infer<typeof WalletView>

export const WalletResponse = z.object({ wallet: WalletView, costs: CoinCosts })

export const VipTierViewSchema = z.object({
  level: z.number().int(),
  minPoints: z.number().int(),
  badgeAssetId: z.string().nullable(),
  rankUpBonusCoins: z.number().int(),
  freeCloneGrant: z.number().int(),
  maxClonedVoices: z.number().int(),
  directorNotesMax: z.number().int(),
  activeVoiceNoteCost: z.number().int(),
  activeVoiceCloneCost: z.number().int(),
  activeCheckinBonusPct: z.number().int(),
  activeProAudioTags: z.boolean(),
})
export type VipTierView = z.infer<typeof VipTierViewSchema>

export const CatalogPack = z.object({
  id: PackId,
  coins: z.number().int(),
  baseCoins: z.number().int(),
  bonusPct: z.number(),
  liveMinutes: z.number().int(),
  amount: z.number(),
  currency: BillingCurrency,
  vipPoints: z.number().int().optional(),
  unlocksVipLevel: z.number().int().nullable().optional(),
  dailyBonusCoins: z.number().int().optional(),
  assetId: z.string().optional(),
  mode: z.enum(['payment', 'subscription']),
  firstTimeOnly: z.boolean(),
  popular: z.boolean(),
  bestValue: z.boolean().optional(),
  paymentMethods: z.array(z.enum(['promptpay', 'card'])),
  available: z.boolean(),
})
export type CatalogPack = z.infer<typeof CatalogPack>

export const CatalogResponse = z.object({
  currency: BillingCurrency,
  costs: CoinCosts,
  firstTopupAvailable: z.boolean().optional(),
  vipTiers: z.array(VipTierViewSchema).optional(),
  checkin: z.object({
    dailyCoins: z.number().int(),
    day7BonusCoins: z.number().int(),
  }),
  packs: z.array(CatalogPack),
})
export type CatalogResponse = z.infer<typeof CatalogResponse>

/** Shape shared by spend success and the 402 QUOTA_EXCEEDED body. */
export const WalletEnvelope = z.object({ wallet: WalletView })

export const DailyCheckinResponse = z.object({ claimed: z.boolean(), wallet: WalletView })
export const PassDailyResponse = z.object({
  claimed: z.boolean(),
  coinsAwarded: z.number().int(),
  wallet: WalletView,
})

export const CheckoutResponse = z.object({ checkoutUrl: z.url() })

export const VoiceNoteResponse = z.object({
  voiceNoteAudioUrl: z.string().nullable(),
  wallet: WalletView.nullable(),
})

export type BillingErrorCode = 'load' | 'checkin' | 'checkout' | 'unauthorized'

export function formatPackPrice(amount: number, currency: BillingCurrency, locale: string): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: currency.toUpperCase(),
    minimumFractionDigits: currency === 'thb' ? 0 : 2,
  }).format(amount)
}

/** Day slots already claimed in the current 7-day cycle (server restarts at day 1 after day 7). */
export function claimedCheckinDays(
  wallet: Pick<WalletView, 'checkinStreak' | 'canClaimDaily'>,
): number {
  return wallet.canClaimDaily ? wallet.checkinStreak % 7 : wallet.checkinStreak
}
