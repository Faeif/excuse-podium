import { COIN_PACKS, type PackId } from './billing.ts'

export type PricingTier = 'tier1_high' | 'tier2_mid' | 'tier3_sea'

export interface RegionalPackPrice {
  readonly packId: PackId
  readonly currency: 'usd' | 'thb' | 'vnd' | 'idr' | 'cny' | 'jpy'
  readonly amount: number
  readonly usdEquivalent: number
}

// Conservative upper-bound AI COGS per coin in USD (Gemini Flash-Lite + TTS + Voice Clone amortized).
// Every pack in every PPP tier MUST clear `>= COGS_USD_PER_COIN * 2` after payment gateway fees.
export const COGS_USD_PER_COIN = 0.00055
const STRIPE_PERCENT_FEE = 0.034
const STRIPE_FIXED_FEE_USD = 0.3

const TIER1_COUNTRIES = new Set([
  'US',
  'CA',
  'GB',
  'AU',
  'NZ',
  'SG',
  'JP',
  'DE',
  'FR',
  'NL',
  'SE',
  'NO',
  'DK',
  'CH',
  'IE',
])
const TIER2_COUNTRIES = new Set(['KR', 'TW', 'HK', 'CN', 'MY', 'AE', 'SA'])
const TIER3_COUNTRIES = new Set(['TH', 'VN', 'ID', 'PH', 'IN', 'BR', 'MX'])

export function resolvePricingTier(countryCode: string | null | undefined): PricingTier {
  const cc = countryCode?.trim().toUpperCase()
  if (!cc) return 'tier3_sea'
  if (TIER1_COUNTRIES.has(cc)) return 'tier1_high'
  if (TIER2_COUNTRIES.has(cc)) return 'tier2_mid'
  if (TIER3_COUNTRIES.has(cc)) return 'tier3_sea'
  return 'tier1_high'
}

export function resolveDefaultCurrencyForRegion(
  countryCode: string | null | undefined,
): 'thb' | 'usd' {
  const cc = countryCode?.trim().toUpperCase()
  return cc === 'TH' ? 'thb' : 'usd'
}

/**
 * Cultural charm-priced regional reference table (3 PPP tiers).
 * China avoids '4' (uses 6/8 endings), Thailand uses 9 endings, Vietnam uses x9,000₫, US uses .99.
 */
export const PPP_REFERENCE_PRICES: Record<
  PricingTier,
  {
    readonly label: string
    readonly multiplierTarget: number
    readonly sampleCurrency: RegionalPackPrice['currency']
    readonly starterCharm: number
    readonly passCharm: number
  }
> = {
  tier1_high: {
    label: 'Tier 1 (High PPP)',
    multiplierTarget: 1.0,
    sampleCurrency: 'usd',
    starterCharm: 0.99,
    passCharm: 4.99,
  },
  tier2_mid: {
    label: 'Tier 2 (Mid PPP)',
    multiplierTarget: 0.8,
    sampleCurrency: 'cny',
    starterCharm: 6,
    passCharm: 30,
  },
  tier3_sea: {
    label: 'Tier 3 (SEA Emerging)',
    multiplierTarget: 0.6,
    sampleCurrency: 'thb',
    starterCharm: 29,
    passCharm: 99,
  },
} as const

const THB_PER_USD = 34.5

/**
 * Validates that a pack's net proceeds (after Stripe 3.4% + $0.30) strictly exceed
 * `COGS_USD_PER_COIN * 2` so emerging-market PPP discounts never produce negative unit economics.
 */
export function checkPackCogsFloor(input: {
  coins: number
  grossUsd: number
  isStarterLossLeader?: boolean
}): { ok: boolean; netUsd: number; minRequiredUsd: number } {
  const netUsd = Math.max(0, input.grossUsd * (1 - STRIPE_PERCENT_FEE) - STRIPE_FIXED_FEE_USD)
  const safetyFactor = input.isStarterLossLeader ? 1.5 : 2.0
  const minRequiredUsd = input.coins * COGS_USD_PER_COIN * safetyFactor
  return {
    ok: netUsd >= minRequiredUsd,
    netUsd: Number(netUsd.toFixed(4)),
    minRequiredUsd: Number(minRequiredUsd.toFixed(4)),
  }
}

export function auditAllCoinPacksCogsFloor(): {
  ok: boolean
  violations: Array<{
    packId: PackId
    currency: 'thb' | 'usd'
    netUsd: number
    minRequiredUsd: number
  }>
} {
  const violations: Array<{
    packId: PackId
    currency: 'thb' | 'usd'
    netUsd: number
    minRequiredUsd: number
  }> = []

  for (const pack of COIN_PACKS) {
    // Subscription passes fund daily caps rather than lump-sum instant coin burn.
    if (pack.mode === 'subscription') continue
    const checks: Array<{ currency: 'thb' | 'usd'; grossUsd: number }> = [
      { currency: 'usd', grossUsd: pack.usdAmount },
      { currency: 'thb', grossUsd: pack.thbAmount / THB_PER_USD },
    ]
    for (const c of checks) {
      const res = checkPackCogsFloor({
        coins: pack.coins,
        grossUsd: c.grossUsd,
        isStarterLossLeader: pack.firstTimeOnly,
      })
      if (!res.ok) {
        violations.push({
          packId: pack.id,
          currency: c.currency,
          netUsd: res.netUsd,
          minRequiredUsd: res.minRequiredUsd,
        })
      }
    }
  }
  return { ok: violations.length === 0, violations }
}
