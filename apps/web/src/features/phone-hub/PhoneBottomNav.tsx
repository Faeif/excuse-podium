import { motion } from 'motion/react'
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
    <motion.nav
      layoutRoot
      aria-label={t('phoneHub.navAria')}
      className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 mx-auto max-w-md rounded-pill border-2 border-cream/15 bg-ink/90 p-1.5 shadow-float backdrop-blur-md md:hidden"
    >
      <ul className="grid grid-cols-4 gap-1">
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
                className={`relative flex min-h-12 items-center justify-center rounded-pill px-1 font-display text-label font-bold transition-colors focus-visible:outline-3 focus-visible:outline-cream ${
                  active ? 'text-ink' : 'text-cream-dim hover:text-cream active:text-cream'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="phone-tab-indicator"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-pill bg-marquee"
                  />
                )}
                <span className="relative">{t(item.labelKey)}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </motion.nav>
  )
}
