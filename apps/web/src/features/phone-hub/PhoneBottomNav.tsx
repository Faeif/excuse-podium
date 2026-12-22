import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'wouter'

const PHONE_TABS = [
  { href: '/', labelKey: 'phoneHub.home' },
  { href: '/episodes', labelKey: 'phoneHub.episodes' },
  { href: '/create', labelKey: 'phoneHub.create' },
  { href: '/settings', labelKey: 'phoneHub.settings' },
] as const

export function PhoneBottomNav() {
  const [location] = useLocation()
  const { t } = useTranslation('settings')

  return (
    <nav
      aria-label={t('phoneHub.navAria')}
      className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-ink-soft bg-ink/95 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-sm md:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-4 gap-1">
        {PHONE_TABS.map((item) => {
          const active =
            item.href === '/'
              ? location === '/'
              : location === item.href || location.startsWith(`${item.href}/`)
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-11 items-center justify-center rounded-pill px-2 py-2 font-display text-caption font-extrabold transition-colors ${
                  active
                    ? 'bg-marquee text-ink'
                    : 'text-cream-dim hover:bg-ink-soft hover:text-cream'
                }`}
              >
                {t(item.labelKey)}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
