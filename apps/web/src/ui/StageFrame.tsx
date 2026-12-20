import { assetUrl } from '@ep/assets'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'wouter'
import { LanguageSwitcher } from './LanguageSwitcher.tsx'

export interface StageFrameProps {
  children: ReactNode
  fullBleed?: boolean
  hideNav?: boolean
}

const NAV_ITEMS = [
  { href: '/episodes', labelKey: 'nav.episodes' },
  { href: '/create', labelKey: 'nav.create' },
  { href: '/settings', labelKey: 'nav.settings' },
] as const

export function StageFrame({ children, fullBleed = false, hideNav = false }: StageFrameProps) {
  const [location] = useLocation()
  const { t } = useTranslation()

  return (
    <div className="flex min-h-dvh w-full flex-col bg-ink text-cream">
      {!hideNav && (
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b-2 border-ink-soft bg-ink/95 px-5 py-3 backdrop-blur-sm">
          <Link
            href="/"
            className="font-display text-title font-black italic tracking-tight text-marquee"
          >
            {t('app.wordmark')}
          </Link>

          <nav
            aria-label={t('nav.primaryLabel')}
            className="flex items-center gap-1 rounded-pill border-2 border-ink-soft bg-ink-soft p-1"
          >
            {NAV_ITEMS.map((item) => {
              const active = location === item.href || location.startsWith(`${item.href}/`)
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`min-h-11 rounded-pill px-4 py-2 font-display text-label font-extrabold transition-colors ${
                    active ? 'bg-cream text-ink' : 'text-cream-dim hover:text-cream'
                  }`}
                >
                  {t(item.labelKey)}
                </Link>
              )
            })}
          </nav>

          <div className="flex items-center gap-2">
            <LanguageSwitcher compact />
            <Link
              href="/settings"
              className="flex min-h-11 items-center gap-2 rounded-pill border-2 border-ink-soft bg-ink-soft px-3 py-1.5 font-display text-caption font-bold text-cream hover:border-marquee"
            >
              <span>{t('roles.host')}</span>
              <img
                src={assetUrl('avatar.f1-creator', 256)}
                alt={t('nav.hostProfileAlt')}
                className="size-8 rounded-pill border-2 border-marquee object-cover"
              />
            </Link>
          </div>
        </header>
      )}

      <main className={fullBleed ? 'flex flex-1 flex-col' : 'mx-auto w-full max-w-6xl flex-1 p-5'}>
        {children}
      </main>
    </div>
  )
}
