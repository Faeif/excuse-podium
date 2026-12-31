import { localeUrlPrefix, normalizeContentLocale, resolveBcp47 } from '@ep/contracts'
import {
  normalizeLocale,
  type resources,
  SOURCE_LOCALE,
  SUPPORTED_LOCALES,
  type SupportedLocale,
} from '@ep/i18n'
import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import thCommon from '../../../../packages/i18n/messages/th/common.json' with { type: 'json' }
import { ensureLocaleFontLoaded } from './fonts.ts'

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

/** Extracts a supported active UI locale prefix from URL paths like `/th/episodes` or `/en/stories/x`. */
export function resolveLocalePrefixFromPath(pathname: string): {
  locale: SupportedLocale | null
  prefix: string | null
  strippedPath: string
} {
  const match = pathname.match(/^\/([a-z]{2}(?:-[a-z]{2})?)(\/.*|$)/i)
  if (!match) return { locale: null, prefix: null, strippedPath: pathname || '/' }
  const candidate = match[1]?.toLowerCase() ?? ''
  const active = SUPPORTED_LOCALES.find((l) => localeUrlPrefix(l) === candidate)
  if (!active) return { locale: null, prefix: null, strippedPath: pathname || '/' }
  const rest = match[2] || '/'
  return {
    locale: active,
    prefix: `/${candidate}`,
    strippedPath: rest.startsWith('/') ? rest : `/${rest}`,
  }
}

/** Keeps `<link rel="canonical">` and `hreflang` alternates synced across SPA navigations. */
export function syncSeoLocaleTags(strippedPath: string, activeLocale: SupportedLocale): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return
  const origin = window.location.origin
  const cleanPath = strippedPath === '/' ? '' : strippedPath
  const canonicalUrl = `${origin}/${localeUrlPrefix(activeLocale)}${cleanPath}`

  let canonical = document.head.querySelector('link[rel="canonical"]')
  if (!canonical) {
    canonical = document.createElement('link')
    canonical.setAttribute('rel', 'canonical')
    document.head.appendChild(canonical)
  }
  canonical.setAttribute('href', canonicalUrl)

  for (const old of document.head.querySelectorAll('link[data-ep-hreflang="1"]')) {
    old.remove()
  }
  for (const loc of SUPPORTED_LOCALES) {
    const link = document.createElement('link')
    link.setAttribute('rel', 'alternate')
    link.setAttribute('hreflang', resolveBcp47(loc))
    link.setAttribute('href', `${origin}/${localeUrlPrefix(loc)}${cleanPath}`)
    link.setAttribute('data-ep-hreflang', '1')
    document.head.appendChild(link)
  }
  const xDefault = document.createElement('link')
  xDefault.setAttribute('rel', 'alternate')
  xDefault.setAttribute('hreflang', 'x-default')
  xDefault.setAttribute('href', `${origin}/en${cleanPath}`)
  xDefault.setAttribute('data-ep-hreflang', '1')
  document.head.appendChild(xDefault)
}

export function resolveInitialLocale(): SupportedLocale {
  if (typeof window !== 'undefined') {
    const fromPath = resolveLocalePrefixFromPath(window.location.pathname).locale
    if (fromPath) return fromPath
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
    // First-visit fallback: respect browser preferred languages when they match an active UI locale.
    for (const navLang of navigator.languages ?? [navigator.language]) {
      const matched = normalizeContentLocale(navLang)
      if (matched && (SUPPORTED_LOCALES as readonly string[]).includes(matched)) {
        return matched as SupportedLocale
      }
    }
  }
  return SOURCE_LOCALE
}

function syncDocumentLang(locale: SupportedLocale): void {
  ensureLocaleFontLoaded(locale)
  if (typeof document !== 'undefined') {
    try {
      const store = (
        window as Window & {
          cookieStore?: { set: (o: { name: string; value: string; path: string }) => Promise<void> }
        }
      ).cookieStore
      if (store) {
        void store.set({ name: 'ep_locale', value: locale, path: '/' }).catch(() => {})
      }
    } catch {
      // ignore cookie restrictions
    }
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
