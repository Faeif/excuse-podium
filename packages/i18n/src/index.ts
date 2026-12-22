import enCards from '../messages/en/cards.json' with { type: 'json' }
import enCommon from '../messages/en/common.json' with { type: 'json' }
import enEntry from '../messages/en/entry.json' with { type: 'json' }
import enHost from '../messages/en/host.json' with { type: 'json' }
import enLobby from '../messages/en/lobby.json' with { type: 'json' }
import enPhone from '../messages/en/phone.json' with { type: 'json' }
import thCards from '../messages/th/cards.json' with { type: 'json' }
import thCommon from '../messages/th/common.json' with { type: 'json' }
import thEntry from '../messages/th/entry.json' with { type: 'json' }
import thHost from '../messages/th/host.json' with { type: 'json' }
import thLobby from '../messages/th/lobby.json' with { type: 'json' }
import thPhone from '../messages/th/phone.json' with { type: 'json' }

export { matchesLiveWord } from './wordMatch.ts'

export const SOURCE_LOCALE = 'th'
export const SUPPORTED_LOCALES = ['th', 'en'] as const
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number]

export function normalizeLocale(raw: string | null | undefined): SupportedLocale {
  if (!raw) return SOURCE_LOCALE
  const prefix = raw.trim().toLowerCase().split(/[-_]/)[0]
  return (SUPPORTED_LOCALES as readonly string[]).includes(prefix ?? '')
    ? (prefix as SupportedLocale)
    : SOURCE_LOCALE
}

type Messages = {
  common: typeof thCommon
  lobby: typeof thLobby
  cards: typeof thCards
  entry: typeof thEntry
  phone: typeof thPhone
  host: typeof thHost
}

export const resources: Record<SupportedLocale, Messages> = {
  th: {
    common: thCommon,
    lobby: thLobby,
    cards: thCards,
    entry: thEntry,
    phone: thPhone,
    host: thHost,
  },
  en: {
    common: enCommon,
    lobby: enLobby,
    cards: enCards,
    entry: enEntry,
    phone: enPhone,
    host: enHost,
  },
}

export type Namespace = keyof Messages
