import { normalizeLocale, type resources, SOURCE_LOCALE, type SupportedLocale } from '@ep/i18n'
import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import thCommon from '../../../../packages/i18n/messages/th/common.json' with { type: 'json' }

const LOCALE_STORAGE_KEY = 'ep.locale.v1'

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common'
    resources: (typeof resources)[typeof SOURCE_LOCALE]
  }
}

type LocaleBundle = Record<string, Record<string, unknown>>

// Each language compiles to its own lazy chunk so visitors only download the active language
// (scales O(1) as zh/vi/ja/ko are added, while keeping cross-namespace t(..., { ns }) synchronous).
const LOCALE_LOADERS: Record<SupportedLocale, () => Promise<{ default: LocaleBundle }>> = {
  th: () => import('./locales/th.ts'),
  en: () => import('./locales/en.ts'),
}

const loadedLocales = new Set<SupportedLocale>()
const inflightLocales = new Map<SupportedLocale, Promise<void>>()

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

async function ensureLocaleLoaded(locale: SupportedLocale): Promise<void> {
  if (loadedLocales.has(locale)) return
  let pending = inflightLocales.get(locale)
  if (!pending) {
    pending = LOCALE_LOADERS[locale]()
      .then((mod) => {
        for (const [ns, messages] of Object.entries(mod.default)) {
          i18n.addResourceBundle(locale, ns, messages, true, true)
        }
        loadedLocales.add(locale)
      })
      .finally(() => {
        inflightLocales.delete(locale)
      })
    inflightLocales.set(locale, pending)
  }
  await pending
}

const initialLocale = resolveInitialLocale()

const initPromise = i18n.use(initReactI18next).init({
  resources: {
    th: { common: thCommon },
  },
  lng: initialLocale,
  fallbackLng: SOURCE_LOCALE,
  defaultNS: 'common',
  interpolation: { escapeValue: false },
})

syncDocumentLang(initialLocale)

/** Resolves once the initial active language bundle is loaded into i18next. */
export const i18nReady: Promise<void> = initPromise.then(() => ensureLocaleLoaded(initialLocale))

export function setAppLocale(locale: SupportedLocale): void {
  const next = normalizeLocale(locale)
  syncDocumentLang(next)
  void ensureLocaleLoaded(next).then(() => i18n.changeLanguage(next))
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
