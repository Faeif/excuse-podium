import { ALL_LOCALE_PROFILES, localeUrlPrefix } from '@ep/contracts'
import { normalizeUiLocale, UI_LOCALES, type UiLocale } from '@ep/i18n'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { resolveLocalePrefixFromPath, setAppLocale } from '../app/i18n.ts'

export interface LanguageSwitcherProps {
  compact?: boolean
}

function applyLocaleWithUrl(next: UiLocale) {
  setAppLocale(next)
  if (typeof window !== 'undefined') {
    const info = resolveLocalePrefixFromPath(window.location.pathname)
    if (info.prefix) {
      const rest = info.strippedPath === '/' ? '' : info.strippedPath
      const nextUrl = `/${localeUrlPrefix(next)}${rest}${window.location.search}${window.location.hash}`
      window.history.replaceState(window.history.state, '', nextUrl)
    }
  }
}

/**
 * Sleek dark/gold Globe Popover selector listing all 9 public UI locales by native name
 * and short code (no country flags — languages span multiple countries).
 */
export function LanguageSwitcher({ compact = false }: LanguageSwitcherProps) {
  const { t, i18n } = useTranslation()
  const current: UiLocale = normalizeUiLocale(i18n.resolvedLanguage ?? i18n.language)
  const [open, setOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const activeProfile = ALL_LOCALE_PROFILES[current]

  return (
    <div ref={menuRef} className="relative inline-flex items-center">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('lang.switcherAria')}
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-pill border-2 border-ink-soft bg-ink-soft font-display text-caption font-bold text-cream transition-colors hover:border-marquee/60 focus-visible:outline-3 focus-visible:outline-cream ${
          compact ? 'px-2.5' : 'px-3'
        }`}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="h-4 w-4 shrink-0 text-marquee"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18" />
        </svg>
        <span>{activeProfile.shortCode}</span>
      </button>
      {open && (
        <div
          role="menu"
          aria-label={t('lang.switcherAria')}
          className="absolute right-0 top-full z-50 mt-2 max-h-[70dvh] w-56 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border border-cream/15 bg-ink shadow-xl"
        >
          {UI_LOCALES.map((loc) => {
            const profile = ALL_LOCALE_PROFILES[loc]
            const active = loc === current
            return (
              <button
                key={loc}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                onClick={() => {
                  applyLocaleWithUrl(loc)
                  setOpen(false)
                }}
                className={`flex w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 text-left text-small transition-colors ${
                  active ? 'bg-marquee/15 font-bold text-marquee' : 'text-cream hover:bg-ink-soft'
                }`}
              >
                <span className="truncate">{profile.nativeName}</span>
                <span className="shrink-0 font-mono text-caption text-cream-dim">
                  {profile.shortCode}
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
