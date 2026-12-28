import { normalizeLocale, resources, SOURCE_LOCALE, type SupportedLocale } from '@ep/i18n'
import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

const LOCALE_STORAGE_KEY = 'ep.locale.v1'

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common'
    resources: (typeof resources)[typeof SOURCE_LOCALE]
  }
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

void i18n.use(initReactI18next).init({
  resources,
  lng: initialLocale,
  fallbackLng: SOURCE_LOCALE,
  defaultNS: 'common',
  interpolation: { escapeValue: false },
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
