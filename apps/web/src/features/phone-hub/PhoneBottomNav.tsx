import { motion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'wouter'
import {
  IconBookOpen,
  IconMessageCircle,
  IconSliders,
  IconSparkles,
} from '../../ui/StudioIcons.tsx'

const PHONE_TABS = [
  {
    href: '/episodes',
    aliases: ['/', '/episodes'],
    labelKey: 'phoneHub.episodes',
    Icon: IconBookOpen,
  },
  {
    href: '/chat',
    aliases: ['/chat', '/inbox'],
    labelKey: 'phoneHub.chat',
    Icon: IconMessageCircle,
  },
  { href: '/create', aliases: ['/create'], labelKey: 'phoneHub.create', Icon: IconSparkles },
  { href: '/settings', aliases: ['/settings'], labelKey: 'phoneHub.settings', Icon: IconSliders },
] as const

export function PhoneBottomNav() {
  const [location] = useLocation()
  const { t } = useTranslation('settings')

  if (!PHONE_TABS.some((tab) => (tab.aliases as readonly string[]).includes(location))) return null

  return (
    <motion.nav
      layoutRoot
      aria-label={t('phoneHub.navAria')}
      className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 mx-auto max-w-md rounded-lg border-2 border-cream/15 bg-ink/90 p-1.5 shadow-float backdrop-blur-md md:hidden"
    >
      <ul className="grid grid-cols-4 gap-1">
        {PHONE_TABS.map(({ href, aliases, labelKey, Icon }) => {
          const active = (aliases as readonly string[]).includes(location)
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-md px-1 font-display text-micro font-bold transition-colors focus-visible:outline-3 focus-visible:outline-cream ${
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
                <Icon size={18} className="relative" />
                <span className="relative truncate">{t(labelKey)}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </motion.nav>
  )
}
