import { z } from 'zod'
import { cleanSingleLineText } from './player.ts'
import { Slug } from './scenario.ts'

/** Single source of truth for legal entity & compliance metadata across all 9 locales. */
export const LEGAL_CONFIG = {
  brandName: 'Excuse Podium',
  entityName: 'Excuse Podium',
  dpoEmail: 'faeif2000@gmail.com',
  supportEmail: 'faeif2000@gmail.com',
  effectiveDate: '2026-12-31',
  docVersion: '2026-12-31.v2',
  governingLaw: 'Thailand (PDPA B.E. 2562)',
  reportSlaHours: 48,
  welcomeBonusCoins: 30,
  sourceSurveyBonusCoins: 5,
  defaultMinAge: 15,
  euCountries: new Set([
    'AT',
    'BE',
    'BG',
    'HR',
    'CY',
    'CZ',
    'DK',
    'EE',
    'FI',
    'FR',
    'DE',
    'GR',
    'HU',
    'IE',
    'IT',
    'LV',
    'LT',
    'LU',
    'MT',
    'NL',
    'PL',
    'PT',
    'RO',
    'SK',
    'SI',
    'ES',
    'SE',
  ]),
} as const

export function minAgeForRegion(countryCode: string | null | undefined): number {
  const cc = (countryCode ?? '').trim().toUpperCase()
  if (cc === 'KR' || cc === 'US') return 14
  if (cc === 'TH') return 15
  if (LEGAL_CONFIG.euCountries.has(cc)) return 16
  return LEGAL_CONFIG.defaultMinAge
}

export interface SubprocessorEntry {
  readonly name: string
  readonly category: 'hosting' | 'ai' | 'voice' | 'auth' | 'payments'
  readonly region: string
  readonly dataProcessed: string
  readonly purpose: string
  readonly zeroTraining: boolean
}

/** Public vendor registry without leaking internal model IDs, pricing, or prompt routing. */
export const LEGAL_SUBPROCESSORS: readonly SubprocessorEntry[] = [
  {
    name: 'Google Cloud Platform',
    category: 'hosting',
    region: 'Singapore (asia-southeast1)',
    dataProcessed: 'Account identifiers, stories, media files, operational logs',
    purpose: 'Application hosting, managed PostgreSQL database, encrypted object storage',
    zeroTraining: true,
  },
  {
    name: 'OpenRouter',
    category: 'ai',
    region: 'United States',
    dataProcessed: 'Story prompt context, player choices, chat inputs (no email/password)',
    purpose: 'AI story direction and character dialogue with data_collection=deny routing',
    zeroTraining: true,
  },
  {
    name: 'Soniox',
    category: 'voice',
    region: 'United States / EU',
    dataProcessed: 'Microphone audio (when speaking) and dialogue text (when TTS enabled)',
    purpose: 'Real-time speech-to-text transcription and character voice synthesis',
    zeroTraining: true,
  },
  {
    name: 'Google / Apple Sign-In',
    category: 'auth',
    region: 'Global',
    dataProcessed: 'OAuth subject ID, verified email, display name, avatar URL',
    purpose: 'Passwordless account authentication',
    zeroTraining: true,
  },
  {
    name: 'Stripe / App Store / Google Play',
    category: 'payments',
    region: 'Global / Thailand',
    dataProcessed: 'Order ID, currency, amount, tax/receipt metadata (no raw card numbers on EP)',
    purpose: 'Virtual coin purchases, subscriptions, and refund processing',
    zeroTraining: true,
  },
] as const

export type RetentionPolicyId =
  | 'accountProfile'
  | 'accessLogs'
  | 'consentRecords'
  | 'complaintsReports'
  | 'billingTax'
  | 'antiFarmHash'

export interface RetentionPolicyRow {
  readonly id: RetentionPolicyId
  readonly period: string
  readonly basis: string
}

export const LEGAL_RETENTION_ROWS: readonly RetentionPolicyRow[] = [
  {
    id: 'accountProfile',
    period: 'While active (deleted immediately on request)',
    basis: 'Contract',
  },
  { id: 'accessLogs', period: '90 days', basis: 'Security & Thai Computer Crime Act' },
  {
    id: 'consentRecords',
    period: '5 years after withdrawal/closure',
    basis: 'Legal compliance (PDPA/GDPR)',
  },
  { id: 'complaintsReports', period: '3 years', basis: 'Dispute resolution & safety' },
  { id: 'billingTax', period: '5 years', basis: 'Statutory tax & accounting law' },
  {
    id: 'antiFarmHash',
    period: 'HMAC hash only (no raw email)',
    basis: 'Legitimate interest (anti-fraud)',
  },
] as const

export const PRONOUN_OPTIONS = ['she', 'he', 'they', 'you'] as const
export const PronounOption = z.enum(PRONOUN_OPTIONS)
export type PronounOption = z.infer<typeof PronounOption>

export const SOURCE_CHANNELS = [
  'tiktok',
  'instagram',
  'x',
  'youtube',
  'friend',
  'discord_line',
  'search',
  'other',
] as const
export const SourceChannel = z.enum(SOURCE_CHANNELS)
export type SourceChannel = z.infer<typeof SourceChannel>

export const AttributionTouch = z
  .object({
    utmSource: z.string().max(64).optional(),
    utmMedium: z.string().max(64).optional(),
    utmCampaign: z.string().max(96).optional(),
    utmContent: z.string().max(96).optional(),
    ref: z.string().max(64).optional(),
    landingPath: z.string().max(180).optional(),
    capturedAt: z.string().max(40).optional(),
  })
  .strict()
export type AttributionTouch = z.infer<typeof AttributionTouch>

export const ConsentSubmitRequest = z
  .object({
    acceptTerms: z.literal(true),
    acceptPrivacy: z.literal(true),
    confirmAge: z.literal(true),
    marketingOptIn: z.boolean().default(false),
    analyticsOptIn: z.boolean().default(false),
    docVersion: z.string().min(4).max(32).default(LEGAL_CONFIG.docVersion),
    locale: z.string().min(2).max(16).default('th'),
    attribution: AttributionTouch.optional(),
  })
  .strict()
export type ConsentSubmitRequest = z.infer<typeof ConsentSubmitRequest>

export const OnboardingCountryRequest = z
  .object({
    country: z.string().regex(/^[A-Z]{2}$/),
  })
  .strict()
export type OnboardingCountryRequest = z.infer<typeof OnboardingCountryRequest>

export const OnboardingPreferencesRequest = z
  .object({
    visualStyles: z.array(z.string().min(1).max(32)).max(8).default([]),
    preferredGenres: z.array(z.string().min(1).max(40)).max(8).default([]),
    characterTypes: z.array(z.string().min(1).max(40)).max(8).default([]),
  })
  .strict()
export type OnboardingPreferencesRequest = z.infer<typeof OnboardingPreferencesRequest>

export const OnboardingPersonaRequest = z
  .object({
    nickname: cleanSingleLineText(1, 32),
    pronoun: PronounOption.default('you'),
    born: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
  .strict()
export type OnboardingPersonaRequest = z.infer<typeof OnboardingPersonaRequest>

export const SourceSurveyRequest = z
  .object({
    channel: SourceChannel,
  })
  .strict()
export type SourceSurveyRequest = z.infer<typeof SourceSurveyRequest>

export const ContentReportRequest = z
  .object({
    targetKind: z.enum(['catalog', 'story', 'comment', 'post', 'creator']),
    targetId: z.string().trim().min(1).max(120),
    reason: z.enum(['harassment', 'copyright', 'csam_safety', 'spam', 'adult_unmarked', 'other']),
    detail: z.string().trim().max(500).default(''),
  })
  .strict()
export type ContentReportRequest = z.infer<typeof ContentReportRequest>

export const CreatorEventJoinRequest = z
  .object({
    storyId: Slug,
  })
  .strict()
export type CreatorEventJoinRequest = z.infer<typeof CreatorEventJoinRequest>

export interface OnboardingStateResponse {
  needsConsent: boolean
  docVersion: string
  marketingOptIn: boolean
  analyticsOptIn: boolean
  minAge: number
  step: number
  country: string | null
  visualStyles: string[]
  preferredGenres: string[]
  characterTypes: string[]
  nickname: string | null
  pronoun: PronounOption
  hasBirthdate: boolean
  pledgeAccepted: boolean
  welcomeSeen: boolean
  sourceChannel: SourceChannel | null
  sourceRewardClaimed: boolean
  completed: boolean
  walletBalance?: number
}
