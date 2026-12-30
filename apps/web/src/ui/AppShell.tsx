import { assetUrl } from '@ep/assets'
import { normalizeLocale } from '@ep/i18n'
import { motion } from 'motion/react'
import { createContext, type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useSearch } from 'wouter'
import { setAppLocale } from '../app/i18n.ts'
import { prefetchRoute } from '../app/prefetch.ts'
import { BillingModals } from '../components/BillingModals.tsx'
import { CoinEnergyBar } from '../components/CoinEnergyBar.tsx'
import { PwaBanners } from '../components/PwaBanners.tsx'
import { loginPath } from '../features/entry/returnPath.ts'
import { PhoneBottomNav } from '../features/phone-hub/PhoneBottomNav.tsx'
import { useLiveTalkEnabled } from '../features/room-setup/useLiveTalkEnabled.ts'
import { useSession } from '../lib/auth-client.ts'
import { findStoredRoomBearerToken } from '../lib/voiceClone.ts'
import { useCoinWallet } from '../voice/useCoinWallet.ts'
import { BrandLogo } from './BrandLogo.tsx'
import { JoinRoomModal } from './JoinRoomModal.tsx'
import { LanguageSwitcher } from './LanguageSwitcher.tsx'
import { Sticker } from './Sticker.tsx'

export const InsideAppShell = createContext(false)

const NAV_ITEMS = [
  { href: '/episodes', labelKey: 'nav.episodes' },
  { href: '/create', labelKey: 'nav.create' },
  { href: '/settings', labelKey: 'nav.settings' },
] as const

const DOCK_BUTTON_CLASS =
  'min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-pill border-2 border-ink-soft bg-ink-soft px-3 font-display text-caption font-bold whitespace-nowrap text-marquee transition-colors hover:border-marquee focus-visible:outline-3 focus-visible:outline-cream'

/** Routes with their own full-bleed stage or dedicated chrome hide the persistent app header. */
export function hasShellNav(location: string): boolean {
  if (
    location === '/' ||
    location === '/login' ||
    location === '/connect' ||
    location === '/swipe' ||
    location === '/preview'
  ) {
    return false
  }
  if (location.startsWith('/j/')) return false
  if (location.startsWith('/room/') && !location.endsWith('/setup')) return false
  if (/^\/stories\/[^/]+\/play$/.test(location)) return false
  if (/^\/inbox\/[^/]+\/scene$/.test(location)) return false
  if (location.startsWith('/create/')) return false
  return true
}

/**
 * Persistent top bar, bottom tab bar, and shared billing/join modals.
 * Mounted once outside Suspense and Switch so route transitions never remount or shift the bar.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const [location, navigate] = useLocation()
  const search = useSearch()
  const { t, i18n } = useTranslation(['common', 'entry', 'settings'])
  const { data: session, isPending: sessionPending } = useSession()
  const [storedRoomToken] = useState(findStoredRoomBearerToken)
  const [joinOpen, setJoinOpen] = useState(false)
  const showNav = hasShellNav(location)
  const isMobileFullscreenInbox = location === '/inbox'
  const billing = useCoinWallet({
    enabled: showNav,
    playerToken: storedRoomToken,
    apiBase: '',
    defaultCurrency: i18n.language.startsWith('th') ? 'thb' : 'usd',
  })
  const liveTalkEnabled = useLiveTalkEnabled()
  const signInPath = loginPath(search ? `${location}?${search}` : location)
  const currentLocale = normalizeLocale(i18n.resolvedLanguage ?? i18n.language)
  const nextLocale = currentLocale === 'th' ? 'en' : 'th'

  return (
    <InsideAppShell.Provider value={true}>
      <div className="flex min-h-dvh w-full flex-col bg-ink text-cream">
        {showNav && (
          <motion.header
            layoutRoot
            className={`sticky top-3 z-30 mx-auto mt-3 flex w-[calc(100%-1rem)] max-w-7xl items-center justify-between gap-1 rounded-pill border-2 border-ink-soft bg-ink/90 p-1 pl-2 shadow-float backdrop-blur-md sm:w-[calc(100%-1.5rem)] sm:gap-2 sm:p-1.5 sm:pl-3 ${isMobileFullscreenInbox ? 'max-md:hidden' : ''}`}
          >
            <Link
              href="/"
              className="-ml-1 inline-flex min-h-11 shrink-0 items-center rounded-pill pr-1 pl-1 focus-visible:outline-3 focus-visible:outline-cream sm:-ml-2 sm:pl-2"
            >
              <BrandLogo size="sm" className="max-xl:[&>span]:hidden" />
            </Link>

            <nav aria-label={t('nav.primaryLabel')} className="hidden items-center gap-1 md:flex">
              {NAV_ITEMS.map((item) => {
                const active = location === item.href || location.startsWith(`${item.href}/`)
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    onPointerEnter={() => prefetchRoute(item.href)}
                    onFocus={() => prefetchRoute(item.href)}
                    className={`relative inline-flex min-h-11 items-center rounded-pill px-4 font-display text-label font-bold whitespace-nowrap transition-colors focus-visible:outline-3 focus-visible:outline-cream ${
                      active ? 'text-ink' : 'text-cream-dim hover:text-cream'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="dock-tab-indicator"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-pill bg-marquee"
                      />
                    )}
                    <span className="relative">{t(item.labelKey)}</span>
                  </Link>
                )
              })}
            </nav>

            <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
              <button
                type="button"
                onClick={() => setJoinOpen(true)}
                className="inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-pill border-2 border-marquee/70 bg-ink-soft px-2.5 font-display text-micro font-extrabold whitespace-nowrap text-marquee transition-colors hover:bg-marquee hover:text-ink focus-visible:outline-3 focus-visible:outline-cream sm:px-3 sm:text-caption"
              >
                {t('nav.joinRoom')}
              </button>
              <button
                type="button"
                onClick={billing.openPromoModal}
                className={`${DOCK_BUTTON_CLASS} hidden xl:inline-flex`}
              >
                {t('promo.openButton')}
              </button>
              <button
                type="button"
                onClick={billing.openVipModal}
                className={`${DOCK_BUTTON_CLASS} hidden xl:inline-flex`}
              >
                {t('phoneHub.vipBadge', { ns: 'settings' })}
              </button>
              <div className="hidden min-[380px]:inline-flex">
                {billing.wallet ? (
                  <CoinEnergyBar
                    totalCoins={billing.wallet.totalBalance}
                    paidCoins={billing.wallet.paidBalance}
                    promoCoins={billing.wallet.promoBalance}
                    liveMinutes={liveTalkEnabled ? billing.wallet.liveMinutesRemaining : null}
                    canClaimDaily={billing.wallet.canClaimDaily}
                    onOpenShop={billing.openCoinShop}
                  />
                ) : (
                  <button
                    type="button"
                    aria-label={t('account.openShopCta', { ns: 'settings' })}
                    onClick={billing.openCoinShop}
                    className={`${DOCK_BUTTON_CLASS} inline-flex`}
                  >
                    <Sticker id="coin.mic-39" size="xs" />
                  </button>
                )}
              </div>
              <button
                type="button"
                title={t('lang.switcherAria')}
                onClick={() => setAppLocale(nextLocale)}
                className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-pill border-2 border-ink-soft bg-ink-soft px-2 font-display text-micro font-extrabold text-cream transition-colors hover:border-marquee focus-visible:outline-3 focus-visible:outline-cream sm:hidden"
              >
                {t(`lang.${nextLocale}Short`)}
              </button>
              <div className="hidden sm:inline-flex">
                <LanguageSwitcher compact />
              </div>
              <div className="flex min-w-11 shrink-0 justify-end">
                {session?.user ? (
                  <Link
                    href="/settings"
                    className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-pill font-display text-caption font-bold text-cream focus-visible:outline-3 focus-visible:outline-cream xl:pl-2"
                  >
                    <span className="hidden max-w-24 truncate xl:inline">
                      {session.user.name || t('roles.host')}
                    </span>
                    <img
                      src={session.user.image || assetUrl('avatar.f1-creator', 256)}
                      alt={t('nav.hostProfileAlt')}
                      className="size-10 rounded-pill border-2 border-marquee object-cover"
                    />
                  </Link>
                ) : sessionPending ? (
                  <span
                    aria-hidden="true"
                    className="inline-block size-10 animate-pulse rounded-pill bg-ink-soft motion-reduce:animate-none"
                  />
                ) : (
                  <Link
                    href={signInPath}
                    className="inline-flex min-h-11 items-center rounded-pill bg-saved px-2.5 font-display text-micro font-bold whitespace-nowrap text-ink transition-colors hover:bg-cream focus-visible:outline-3 focus-visible:outline-cream sm:px-3.5 sm:text-caption"
                  >
                    {t('home.signIn', { ns: 'entry' })}
                  </Link>
                )}
              </div>
            </div>
          </motion.header>
        )}

        <div className="flex min-h-0 flex-1 flex-col">{children}</div>

        {showNav && !isMobileFullscreenInbox && <PhoneBottomNav />}
        {showNav && <BillingModals billing={billing} onSignIn={() => navigate(signInPath)} />}
        {showNav && <JoinRoomModal open={joinOpen} onClose={() => setJoinOpen(false)} />}
        <PwaBanners />
      </div>
    </InsideAppShell.Provider>
  )
}
