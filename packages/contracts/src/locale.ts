import { LOCALES, type Locale } from './scenario.ts'

export interface LocaleProfile {
  readonly code: string
  readonly nativeName: string
  readonly bcp47: string
  readonly sttHint: string
  readonly fallback: readonly string[]
  readonly cjk: boolean
  readonly wave: 1 | 2 | 3
}

/**
 * Single Source of Truth for active UI locales.
 * Adding a new locale to `LOCALES` in `scenario.ts` requires adding its metadata here at compile time.
 */
export const LOCALE_REGISTRY: Record<Locale, LocaleProfile> = {
  th: {
    code: 'th',
    nativeName: 'ไทย',
    bcp47: 'th-TH',
    sttHint: 'th',
    fallback: ['en'],
    cjk: false,
    wave: 1,
  },
  en: {
    code: 'en',
    nativeName: 'English',
    bcp47: 'en-US',
    sttHint: 'en',
    fallback: ['th'],
    cjk: false,
    wave: 1,
  },
} as const

/**
 * Pre-validated expansion profiles (Wave 2 SEA & Wave 3 East Asia) used by story translations,
 * StudioChat multi-language creation, and STT language hints before full UI chrome rollout.
 */
export const EXPANSION_LOCALE_PROFILES = {
  vi: {
    code: 'vi',
    nativeName: 'Tiếng Việt',
    bcp47: 'vi-VN',
    sttHint: 'vi',
    fallback: ['en', 'th'],
    cjk: false,
    wave: 2,
  },
  id: {
    code: 'id',
    nativeName: 'Bahasa Indonesia',
    bcp47: 'id-ID',
    sttHint: 'id',
    fallback: ['en', 'th'],
    cjk: false,
    wave: 2,
  },
  zh: {
    code: 'zh',
    nativeName: '中文',
    bcp47: 'zh-CN',
    sttHint: 'zh',
    fallback: ['en', 'th'],
    cjk: true,
    wave: 3,
  },
  ja: {
    code: 'ja',
    nativeName: '日本語',
    bcp47: 'ja-JP',
    sttHint: 'ja',
    fallback: ['en', 'th'],
    cjk: true,
    wave: 3,
  },
  ko: {
    code: 'ko',
    nativeName: '한국어',
    bcp47: 'ko-KR',
    sttHint: 'ko',
    fallback: ['en', 'th'],
    cjk: true,
    wave: 3,
  },
} as const satisfies Record<string, LocaleProfile>

export type ContentLocale = Locale | keyof typeof EXPANSION_LOCALE_PROFILES

export const ALL_LOCALE_PROFILES: Record<ContentLocale, LocaleProfile> = {
  ...LOCALE_REGISTRY,
  ...EXPANSION_LOCALE_PROFILES,
}

export const CONTENT_LOCALES = Object.keys(ALL_LOCALE_PROFILES) as ContentLocale[]

export function isContentLocale(raw: string): raw is ContentLocale {
  return raw in ALL_LOCALE_PROFILES
}

export function resolveFallbackChain(locale: string): readonly string[] {
  const normalized = locale.trim().toLowerCase().split(/[-_]/)[0] ?? 'th'
  const profile = (ALL_LOCALE_PROFILES as Record<string, LocaleProfile>)[normalized]
  if (!profile) return [LOCALES[0], ...LOCALES.slice(1)]
  return [profile.code, ...profile.fallback]
}

/**
 * Resolves localized text from a sparse locale map using the canonical fallback chain
 * (e.g. `zh -> en -> th`), enabling soft-launch of new languages story-by-story.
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
  const normalized = locale.trim().toLowerCase().split(/[-_]/)[0] ?? 'th'
  const profile = (ALL_LOCALE_PROFILES as Record<string, LocaleProfile>)[normalized]
  return profile?.sttHint ?? 'th'
}
