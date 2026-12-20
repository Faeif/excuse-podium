import enCommon from '../messages/en/common.json' with { type: 'json' }
import thCommon from '../messages/th/common.json' with { type: 'json' }

export const SOURCE_LOCALE = 'th'
export const SUPPORTED_LOCALES = ['th', 'en'] as const
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number]

type Messages = { common: typeof thCommon }

// Every locale must satisfy the shape of the source locale, so a missing key is a type error.
export const resources: Record<SupportedLocale, Messages> = {
  th: { common: thCommon },
  en: { common: enCommon },
}

export type Namespace = keyof Messages
