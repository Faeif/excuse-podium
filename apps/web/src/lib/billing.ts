import { z } from 'zod'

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

const CoinCosts = z.looseObject({ voiceNote: z.number().int().nonnegative() })

export const WalletView = z.object({
  paidBalance: z.number().int(),
  promoBalance: z.number().int(),
  totalBalance: z.number().int(),
  liveMinutesRemaining: z.number().int(),
  promoExpiresAt: z.string().nullable(),
  canClaimDaily: z.boolean(),
  checkinStreak: z.number().int().min(0).max(7),
  firstTopupAvailable: z.boolean(),
  passActiveUntil: z.string().nullable(),
})
export type WalletView = z.infer<typeof WalletView>

export const WalletResponse = z.object({ wallet: WalletView, costs: CoinCosts })

export const CatalogPack = z.object({
  id: PackId,
  coins: z.number().int(),
  baseCoins: z.number().int(),
  bonusPct: z.number(),
  liveMinutes: z.number().int(),
  amount: z.number(),
  currency: BillingCurrency,
  mode: z.enum(['payment', 'subscription']),
  firstTimeOnly: z.boolean(),
  popular: z.boolean(),
  paymentMethods: z.array(z.enum(['promptpay', 'card'])),
  available: z.boolean(),
})
export type CatalogPack = z.infer<typeof CatalogPack>

export const CatalogResponse = z.object({
  currency: BillingCurrency,
  costs: CoinCosts,
  firstTopupAvailable: z.boolean().optional(),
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
