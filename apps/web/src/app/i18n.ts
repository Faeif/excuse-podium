import {
  type Namespace,
  normalizeLocale,
  type resources,
  SOURCE_LOCALE,
  type SupportedLocale,
} from '@ep/i18n'
import i18n, { type BackendModule } from 'i18next'
import { initReactI18next } from 'react-i18next'
import thCommon from '../../../../packages/i18n/messages/th/common.json' with { type: 'json' }
import thEntry from '../../../../packages/i18n/messages/th/entry.json' with { type: 'json' }

const LOCALE_STORAGE_KEY = 'ep.locale.v1'

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common'
    resources: (typeof resources)[typeof SOURCE_LOCALE]
  }
}

type JsonModule = { default: Record<string, unknown> }
type NamespaceLoader = () => Promise<JsonModule>

// Vite splits every (locale, namespace) JSON into its own lazy chunk so QR party players
// never download Studio/Library/other-language bundles (~400 KB saved from initial JS).
const LAZY_LOADERS: Record<SupportedLocale, Record<Namespace, NamespaceLoader>> = {
  th: {
    common: () => Promise.resolve({ default: thCommon }),
    entry: () => Promise.resolve({ default: thEntry }),
    lobby: () => import('../../../../packages/i18n/messages/th/lobby.json'),
    cards: () => import('../../../../packages/i18n/messages/th/cards.json'),
    host: () => import('../../../../packages/i18n/messages/th/host.json'),
    create: () => import('../../../../packages/i18n/messages/th/create.json'),
    settings: () => import('../../../../packages/i18n/messages/th/settings.json'),
    solo: () => import('../../../../packages/i18n/messages/th/solo.json'),
    studio: () => import('../../../../packages/i18n/messages/th/studio.json'),
    library: () => import('../../../../packages/i18n/messages/th/library.json'),
    notifications: () => import('../../../../packages/i18n/messages/th/notifications.json'),
    phone: () => import('../../../../packages/i18n/messages/th/phone.json'),
  },
  en: {
    common: () => import('../../../../packages/i18n/messages/en/common.json'),
    entry: () => import('../../../../packages/i18n/messages/en/entry.json'),
    lobby: () => import('../../../../packages/i18n/messages/en/lobby.json'),
    cards: () => import('../../../../packages/i18n/messages/en/cards.json'),
    host: () => import('../../../../packages/i18n/messages/en/host.json'),
    create: () => import('../../../../packages/i18n/messages/en/create.json'),
    settings: () => import('../../../../packages/i18n/messages/en/settings.json'),
    solo: () => import('../../../../packages/i18n/messages/en/solo.json'),
    studio: () => import('../../../../packages/i18n/messages/en/studio.json'),
    library: () => import('../../../../packages/i18n/messages/en/library.json'),
    notifications: () => import('../../../../packages/i18n/messages/en/notifications.json'),
    phone: () => import('../../../../packages/i18n/messages/en/phone.json'),
  },
}

const lazyLocaleBackend: BackendModule = {
  type: 'backend',
  init() {},
  read(language, namespace, callback) {
    const locale = normalizeLocale(language)
    const loader = LAZY_LOADERS[locale]?.[namespace as Namespace]
    if (!loader) {
      callback(null, {})
      return
    }
    loader().then(
      (mod) => callback(null, mod.default),
      (err) => callback(err as Error, null),
    )
  },
}

export function resolveInitialLocale(): SupportedLocale {
  if (typeof window !== 'undefined') {
    const fromQuery = new URLSearchParams(window.location.search).get('lang')
    try {
      // A link's language has to outlive the link: a refresh or the next page drops the query.
      if (fromQuery) window.localStorage.setItem(LOCALE_STORAGE_KEY, normalizeLocale(fromQuery))
      const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY)
      if (stored) return normalizeLocale(stored)
    } catch {
      // Storage unavailable (private browsing / SSR)
    }
    if (fromQuery) return normalizeLocale(fromQuery)
  }
  return SOURCE_LOCALE
}

function syncDocumentLang(locale: SupportedLocale): void {
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = locale
  }
}

const initialLocale = resolveInitialLocale()

void i18n
  .use(lazyLocaleBackend)
  .use(initReactI18next)
  .init({
    resources: {
      th: {
        common: thCommon,
        entry: thEntry,
      },
    },
    partialBundledLanguages: true,
    lng: initialLocale,
    fallbackLng: SOURCE_LOCALE,
    defaultNS: 'common',
    ns: ['common', 'entry'],
    interpolation: { escapeValue: false },
    react: { useSuspense: false },
  })

syncDocumentLang(initialLocale)

export function setAppLocale(locale: SupportedLocale): void {
  const next = normalizeLocale(locale)
  void i18n.changeLanguage(next)
  syncDocumentLang(next)
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next)
    } catch {
      // Ignore storage write errors
    }
    // Keep subscribed device's push notification language in sync without extra calls for unsubscribed visitors.
    if ('serviceWorker' in navigator && 'PushManager' in window) {
      void navigator.serviceWorker
        .getRegistration('/')
        .then((reg) => reg?.pushManager.getSubscription())
        .then((sub) => {
          if (!sub) return
          return fetch('/api/push/prefs', {
            method: 'PUT',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ locale: next }),
          })
        })
        .catch(() => {})
    }
  }
}

export function getAppLocale(): SupportedLocale {
  return normalizeLocale(i18n.resolvedLanguage ?? i18n.language)
}

export default i18n
