import { LOCALES, type Locale } from './scenario.ts'

export interface LocaleProfile {
  readonly code: string
  readonly nativeName: string
  readonly shortCode: string
  readonly bcp47: string
  readonly sttHint: string
  readonly fallback: readonly string[]
  readonly cjk: boolean
  readonly wave: 1 | 2 | 3
  readonly ttsVerified: boolean
  readonly fontFamily?: string
  readonly defaultCountry?: string
}

/**
 * Single Source of Truth for active UI locales.
 * Adding a new locale to `LOCALES` in `scenario.ts` requires adding its metadata here at compile time.
 */
export const LOCALE_REGISTRY: Record<Locale, LocaleProfile> = {
  th: {
    code: 'th',
    nativeName: 'ไทย',
    shortCode: 'TH',
    bcp47: 'th-TH',
    sttHint: 'th',
    fallback: ['en'],
    cjk: false,
    wave: 1,
    ttsVerified: true,
    defaultCountry: 'TH',
  },
  en: {
    code: 'en',
    nativeName: 'English',
    shortCode: 'EN',
    bcp47: 'en-US',
    sttHint: 'en',
    fallback: ['th'],
    cjk: false,
    wave: 1,
    ttsVerified: true,
    defaultCountry: 'US',
  },
} as const

/**
 * Pre-validated expansion profiles (Wave 2 Latin SEA/LATAM & Wave 3 High-ARPU CJK)
 * used by story translations, URL routing, AI Director, dynamic font loading, and STT hints.
 * `ttsVerified` stays `false` until Soniox voices pass native ear checks.
 */
export const EXPANSION_LOCALE_PROFILES = {
  id: {
    code: 'id',
    nativeName: 'Bahasa Indonesia',
    shortCode: 'ID',
    bcp47: 'id-ID',
    sttHint: 'id',
    fallback: ['en', 'th'],
    cjk: false,
    wave: 2,
    ttsVerified: false,
    defaultCountry: 'ID',
  },
  vi: {
    code: 'vi',
    nativeName: 'Tiếng Việt',
    shortCode: 'VI',
    bcp47: 'vi-VN',
    sttHint: 'vi',
    fallback: ['en', 'th'],
    cjk: false,
    wave: 2,
    ttsVerified: false,
    defaultCountry: 'VN',
  },
  es: {
    code: 'es',
    nativeName: 'Español',
    shortCode: 'ES',
    bcp47: 'es-419',
    sttHint: 'es',
    fallback: ['en', 'th'],
    cjk: false,
    wave: 2,
    ttsVerified: false,
    defaultCountry: 'MX',
  },
  'pt-BR': {
    code: 'pt-BR',
    nativeName: 'Português (BR)',
    shortCode: 'PT',
    bcp47: 'pt-BR',
    sttHint: 'pt',
    fallback: ['es', 'en', 'th'],
    cjk: false,
    wave: 2,
    ttsVerified: false,
    defaultCountry: 'BR',
  },
  'zh-TW': {
    code: 'zh-TW',
    nativeName: '繁體中文',
    shortCode: 'TW',
    bcp47: 'zh-TW',
    sttHint: 'zh',
    fallback: ['zh', 'en', 'th'],
    cjk: true,
    wave: 3,
    ttsVerified: false,
    fontFamily: 'Noto Sans TC',
    defaultCountry: 'TW',
  },
  ko: {
    code: 'ko',
    nativeName: '한국어',
    shortCode: 'KO',
    bcp47: 'ko-KR',
    sttHint: 'ko',
    fallback: ['en', 'th'],
    cjk: true,
    wave: 3,
    ttsVerified: false,
    fontFamily: 'Noto Sans KR',
    defaultCountry: 'KR',
  },
  ja: {
    code: 'ja',
    nativeName: '日本語',
    shortCode: 'JA',
    bcp47: 'ja-JP',
    sttHint: 'ja',
    fallback: ['en', 'th'],
    cjk: true,
    wave: 3,
    ttsVerified: false,
    fontFamily: 'Noto Sans JP',
    defaultCountry: 'JP',
  },
  zh: {
    code: 'zh',
    nativeName: '简体中文',
    shortCode: 'ZH',
    bcp47: 'zh-CN',
    sttHint: 'zh',
    fallback: ['en', 'th'],
    cjk: true,
    wave: 3,
    ttsVerified: false,
    fontFamily: 'Noto Sans SC',
    defaultCountry: 'CN',
  },
} as const satisfies Record<string, LocaleProfile>

export type ContentLocale = Locale | keyof typeof EXPANSION_LOCALE_PROFILES

export const ALL_LOCALE_PROFILES: Record<ContentLocale, LocaleProfile> = {
  ...LOCALE_REGISTRY,
  ...EXPANSION_LOCALE_PROFILES,
}

export const CONTENT_LOCALES = Object.keys(ALL_LOCALE_PROFILES) as ContentLocale[]

/** Launchable target locales ordered by expansion wave (excludes reserved Mainland zh). */
export const PLANNED_PUBLIC_LOCALES: readonly ContentLocale[] = [
  'th',
  'en',
  'id',
  'vi',
  'es',
  'pt-BR',
  'zh-TW',
  'ko',
  'ja',
]

export function isContentLocale(raw: string): raw is ContentLocale {
  return raw in ALL_LOCALE_PROFILES
}

/**
 * Canonical BCP-47 normalizer preserving Traditional vs Simplified Chinese and Brazilian Portuguese.
 * Examples: `zh-Hant`/`zh-TW`/`zh-HK` -> `zh-TW`, `zh-Hans`/`zh-CN` -> `zh`, `pt-br`/`pt` -> `pt-BR`.
 */
export function normalizeContentLocale(raw: string | null | undefined): ContentLocale | null {
  if (!raw) return null
  const clean = raw.trim().toLowerCase().replaceAll('_', '-')
  if (!clean) return null
  if (clean === 'zh-tw' || clean === 'zh-hk' || clean === 'zh-mo' || clean.startsWith('zh-hant')) {
    return 'zh-TW'
  }
  if (clean === 'zh' || clean === 'zh-cn' || clean === 'zh-sg' || clean.startsWith('zh-hans')) {
    return 'zh'
  }
  if (clean === 'pt' || clean === 'pt-br' || clean.startsWith('pt-')) return 'pt-BR'
  const exact = CONTENT_LOCALES.find((c) => c.toLowerCase() === clean)
  if (exact) return exact
  const primary = clean.split('-')[0] ?? ''
  const byPrimary = CONTENT_LOCALES.find((c) => c.toLowerCase() === primary)
  return byPrimary ?? null
}

/** URL-friendly lowercase slug for locale path prefixes (e.g. `zh-TW` -> `zh-tw`, `pt-BR` -> `pt-br`). */
export function localeUrlPrefix(locale: ContentLocale): string {
  return locale.toLowerCase()
}

export function resolveBcp47(locale: string | null | undefined): string {
  const code = normalizeContentLocale(locale)
  return code ? ALL_LOCALE_PROFILES[code].bcp47 : ALL_LOCALE_PROFILES[LOCALES[0]].bcp47
}

export function isCjkLocale(locale: string | null | undefined): boolean {
  const code = normalizeContentLocale(locale)
  return code ? ALL_LOCALE_PROFILES[code].cjk : false
}

export function resolveStoryLanguageSupport(locale: string | null | undefined): {
  locale: ContentLocale
  bcp47: string
  cjk: boolean
  ttsVerified: boolean
  fontFamily: string | null
  wave: 1 | 2 | 3
} {
  const code = normalizeContentLocale(locale) ?? LOCALES[0]
  const profile = ALL_LOCALE_PROFILES[code]
  return {
    locale: code,
    bcp47: profile.bcp47,
    cjk: profile.cjk,
    ttsVerified: profile.ttsVerified,
    fontFamily: profile.fontFamily ?? null,
    wave: profile.wave,
  }
}

export function resolveFallbackChain(locale: string): readonly string[] {
  const code = normalizeContentLocale(locale)
  if (!code) return [LOCALES[0], ...LOCALES.slice(1)]
  const profile = ALL_LOCALE_PROFILES[code]
  return [profile.code, ...profile.fallback]
}

/**
 * Resolves localized text from a sparse locale map using the canonical fallback chain
 * (e.g. `zh-TW -> zh -> en -> th`), enabling soft-launch of new languages story-by-story.
 */
export function resolveLocalizedText(
  translations: Partial<Record<string, string | undefined>>,
  locale: string,
): string {
  for (const code of resolveFallbackChain(locale)) {
    const hit = translations[code]?.trim()
    if (hit) return hit
  }
  for (const val of Object.values(translations)) {
    const hit = val?.trim()
    if (hit) return hit
  }
  return ''
}

export function sttHintForLocale(locale: string): string {
  const code = normalizeContentLocale(locale)
  return code ? ALL_LOCALE_PROFILES[code].sttHint : 'th'
}

const compactNumberFormatters = new Map<string, Intl.NumberFormat>()
const relativeTimeFormatters = new Map<string, Intl.RelativeTimeFormat>()

/** Formats counts using native compact units (e.g. `1.2万` in ja/zh-TW, `1.2만` in ko, `1.2K` in en). */
export function formatCompactNumber(value: number, locale: string | null | undefined): string {
  const bcp47 = resolveBcp47(locale)
  let fmt = compactNumberFormatters.get(bcp47)
  if (!fmt) {
    fmt = new Intl.NumberFormat(bcp47, { notation: 'compact', maximumFractionDigits: 1 })
    compactNumberFormatters.set(bcp47, fmt)
  }
  return fmt.format(value)
}

/** Formats relative timestamps cleanly in the viewer's locale (e.g. `2 days ago`, `2日前`, `2일 전`). */
export function formatRelativeTime(
  targetMs: number,
  locale: string | null | undefined,
  nowMs = Date.now(),
): string {
  const bcp47 = resolveBcp47(locale)
  let fmt = relativeTimeFormatters.get(bcp47)
  if (!fmt) {
    fmt = new Intl.RelativeTimeFormat(bcp47, { numeric: 'auto' })
    relativeTimeFormatters.set(bcp47, fmt)
  }
  const diffSec = Math.round((targetMs - nowMs) / 1000)
  const abs = Math.abs(diffSec)
  if (abs < 60) return fmt.format(diffSec, 'second')
  if (abs < 3600) return fmt.format(Math.round(diffSec / 60), 'minute')
  if (abs < 86_400) return fmt.format(Math.round(diffSec / 3600), 'hour')
  if (abs < 2_592_000) return fmt.format(Math.round(diffSec / 86_400), 'day')
  if (abs < 31_536_000) return fmt.format(Math.round(diffSec / 2_592_000), 'month')
  return fmt.format(Math.round(diffSec / 31_536_000), 'year')
}
