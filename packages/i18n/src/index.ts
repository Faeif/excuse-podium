import enCards from '../messages/en/cards.json' with { type: 'json' }
import enCommon from '../messages/en/common.json' with { type: 'json' }
import enCreate from '../messages/en/create.json' with { type: 'json' }
import enEntry from '../messages/en/entry.json' with { type: 'json' }
import enHost from '../messages/en/host.json' with { type: 'json' }
import enLibrary from '../messages/en/library.json' with { type: 'json' }
import enLobby from '../messages/en/lobby.json' with { type: 'json' }
import enNotifications from '../messages/en/notifications.json' with { type: 'json' }
import enPhone from '../messages/en/phone.json' with { type: 'json' }
import enSettings from '../messages/en/settings.json' with { type: 'json' }
import enSolo from '../messages/en/solo.json' with { type: 'json' }
import enStudio from '../messages/en/studio.json' with { type: 'json' }
import thCards from '../messages/th/cards.json' with { type: 'json' }
import thCommon from '../messages/th/common.json' with { type: 'json' }
import thCreate from '../messages/th/create.json' with { type: 'json' }
import thEntry from '../messages/th/entry.json' with { type: 'json' }
import thHost from '../messages/th/host.json' with { type: 'json' }
import thLibrary from '../messages/th/library.json' with { type: 'json' }
import thLobby from '../messages/th/lobby.json' with { type: 'json' }
import thNotifications from '../messages/th/notifications.json' with { type: 'json' }
import thPhone from '../messages/th/phone.json' with { type: 'json' }
import thSettings from '../messages/th/settings.json' with { type: 'json' }
import thSolo from '../messages/th/solo.json' with { type: 'json' }
import thStudio from '../messages/th/studio.json' with { type: 'json' }

export const SOURCE_LOCALE = 'th'
/** Legacy party/content locales kept strictly binary (`th` | `en`) for API/deck compatibility. */
export const SUPPORTED_LOCALES = ['th', 'en'] as const
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number]

/** Active public UI locales shipped with complete 12-namespace translations. */
export const UI_LOCALES = ['th', 'en', 'id', 'vi', 'es', 'pt-BR', 'zh-TW', 'ko', 'ja'] as const
export type UiLocale = (typeof UI_LOCALES)[number]

export function normalizeLocale(raw: string | null | undefined): SupportedLocale {
  if (!raw) return SOURCE_LOCALE
  const clean = raw.trim().toLowerCase().replaceAll('_', '-')
  const exact = SUPPORTED_LOCALES.find((l) => l.toLowerCase() === clean)
  if (exact) return exact
  const prefix = clean.split('-')[0] ?? ''
  const byPrefix = SUPPORTED_LOCALES.find((l) => l.toLowerCase() === prefix)
  return byPrefix ?? SOURCE_LOCALE
}

/** Normalizes any BCP-47 tag into an active UI locale, preserving `zh-TW` and `pt-BR`. */
export function normalizeUiLocale(raw: string | null | undefined): UiLocale {
  if (!raw) return SOURCE_LOCALE
  const clean = raw.trim().toLowerCase().replaceAll('_', '-')
  if (clean === 'zh-tw' || clean === 'zh-hk' || clean === 'zh-mo' || clean.startsWith('zh-hant')) {
    return 'zh-TW'
  }
  if (clean === 'pt' || clean === 'pt-br' || clean.startsWith('pt-')) {
    return 'pt-BR'
  }
  const exact = UI_LOCALES.find((l) => l.toLowerCase() === clean)
  if (exact) return exact
  const prefix = clean.split('-')[0] ?? ''
  const byPrefix = UI_LOCALES.find((l) => l.toLowerCase() === prefix)
  return byPrefix ?? SOURCE_LOCALE
}

type Messages = {
  common: typeof thCommon
  lobby: typeof thLobby
  cards: typeof thCards
  entry: typeof thEntry
  host: typeof thHost
  create: typeof thCreate
  settings: typeof thSettings
  solo: typeof thSolo
  studio: typeof thStudio
  library: typeof thLibrary
  notifications: typeof thNotifications
  phone: typeof thPhone
}

// Every locale must satisfy the shape of the source locale, so a missing key is a type error.
export const resources: Record<SupportedLocale, Messages> = {
  th: {
    common: thCommon,
    lobby: thLobby,
    cards: thCards,
    entry: thEntry,
    host: thHost,
    create: thCreate,
    settings: thSettings,
    solo: thSolo,
    studio: thStudio,
    library: thLibrary,
    notifications: thNotifications,
    phone: thPhone,
  },
  en: {
    common: enCommon,
    lobby: enLobby,
    cards: enCards,
    entry: enEntry,
    host: enHost,
    create: enCreate,
    settings: enSettings,
    solo: enSolo,
    studio: enStudio,
    library: enLibrary,
    notifications: enNotifications,
    phone: enPhone,
  },
}

export type Namespace = keyof Messages
