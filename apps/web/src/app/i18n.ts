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
    if (fromQuery) return normalizeLocale(fromQuery)
    try {
      const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY)
      if (stored) return normalizeLocale(stored)
    } catch {
      // Storage unavailable (private browsing / SSR)
    }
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
  }
}

export function getAppLocale(): SupportedLocale {
  return normalizeLocale(i18n.resolvedLanguage ?? i18n.language)
}

export default i18n
