import { motion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'wouter'
import { Sticker } from '../../ui/Sticker.tsx'

const PHONE_TABS = [
  { href: '/episodes', labelKey: 'phoneHub.episodes', sticker: 'sticker.clapper' },
  { href: '/create', labelKey: 'phoneHub.create', sticker: 'sticker.sparkles' },
  { href: '/settings', labelKey: 'phoneHub.settings', sticker: 'sticker.gear' },
] as const

export function PhoneBottomNav() {
  const [location] = useLocation()
  const { t } = useTranslation('settings')

  if (!PHONE_TABS.some((tab) => tab.href === location)) return null

  return (
    <motion.nav
      layoutRoot
      aria-label={t('phoneHub.navAria')}
      className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 mx-auto max-w-md rounded-lg border-2 border-cream/15 bg-ink/90 p-1.5 shadow-float backdrop-blur-md md:hidden"
    >
      <ul className="grid grid-cols-3 gap-1">
        {PHONE_TABS.map((item) => {
          const active = location === item.href
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`relative flex min-h-14 flex-col items-center justify-center rounded-md px-1 font-display text-caption font-bold transition-colors focus-visible:outline-3 focus-visible:outline-cream ${
                  active ? 'text-ink' : 'text-cream-dim hover:text-cream active:text-cream'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="phone-tab-indicator"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-md bg-marquee"
                  />
                )}
                <Sticker id={item.sticker} size="sm" className="relative" />
                <span className="relative">{t(item.labelKey)}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </motion.nav>
  )
}
