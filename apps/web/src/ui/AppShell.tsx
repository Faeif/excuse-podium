import { assetUrl } from '@ep/assets'
import type { NotificationItem } from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { motion } from 'motion/react'
import { createContext, type ReactNode, useEffect, useState } from 'react'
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
import { fetchNotifications, markNotificationsRead } from '../features/social/socialApi.ts'
import { useSession } from '../lib/auth-client.ts'
import { findStoredRoomBearerToken } from '../lib/voiceClone.ts'
import { useCoinWallet } from '../voice/useCoinWallet.ts'
import { BrandLogo } from './BrandLogo.tsx'
import { IconBell } from './ExploreIcons.tsx'
import { JoinRoomModal } from './JoinRoomModal.tsx'
import { LanguageSwitcher } from './LanguageSwitcher.tsx'
import { Sticker } from './Sticker.tsx'
import { IconSend } from './StudioIcons.tsx'

export const InsideAppShell = createContext(false)

const NAV_ITEMS = [
  { href: '/', labelKey: 'nav.episodes' },
  { href: '/souls', labelKey: 'nav.souls' },
  { href: '/create', labelKey: 'nav.create' },
  { href: '/settings', labelKey: 'nav.settings' },
] as const

const DOCK_BUTTON_CLASS =
  'min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-pill border-2 border-ink-soft bg-ink-soft px-3 font-display text-caption font-bold whitespace-nowrap text-marquee transition-colors hover:border-marquee focus-visible:outline-3 focus-visible:outline-cream'

/** Routes with their own full-bleed stage or dedicated chrome hide the persistent app header. */
export function hasShellNav(location: string): boolean {
  if (
    location === '/login' ||
    location === '/onboarding' ||
    location === '/party' ||
    location === '/connect' ||
    location === '/swipe' ||
    location === '/preview' ||
    location === '/studio-preview'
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
  const [notifOpen, setNotifOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [avatarFailed, setAvatarFailed] = useState(false)
  const showNav = hasShellNav(location)
  const isMobileFullscreenInbox = location === '/inbox' || location === '/chat'

  useEffect(() => {
    if (!showNav || !session?.user) {
      setNotifications([])
      setUnreadCount(0)
      return
    }
    let active = true
    fetchNotifications()
      .then((res) => {
        if (!active || !res) return
        setNotifications(res.notifications)
        setUnreadCount(res.unreadCount)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [showNav, session?.user])

  // Close header dropdowns on route change.
  const routeKey = location
  useEffect(() => {
    if (routeKey) {
      setNotifOpen(false)
      setUserMenuOpen(false)
    }
  }, [routeKey])

  // Redirect signed-in users who haven't accepted current legal terms into /onboarding once per session.
  useEffect(() => {
    const userId = session?.user?.id
    if (!userId) return
    if (
      location === '/onboarding' ||
      location === '/login' ||
      location === '/connect' ||
      location === '/studio-preview' ||
      location === '/terms' ||
      location === '/community-guidelines' ||
      location.startsWith('/privacy') ||
      location.startsWith('/j/')
    ) {
      return
    }
    const cacheKey = `ep.onb.ok.${userId}`
    try {
      if (window.sessionStorage.getItem(cacheKey) === '1') return
    } catch {
      // ignore storage errors
    }
    let active = true
    fetch('/api/onboarding/state', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { needsConsent?: boolean } | null) => {
        if (!active || !d) return
        if (!d.needsConsent) {
          try {
            window.sessionStorage.setItem(cacheKey, '1')
          } catch {
            // ignore
          }
          return
        }
        const target = search ? `${location}?${search}` : location
        navigate(`/onboarding?next=${encodeURIComponent(target)}`, { replace: true })
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [session?.user?.id, location, search, navigate])

  const billing = useCoinWallet({
    enabled: showNav && (Boolean(session?.user) || Boolean(storedRoomToken)),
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
                const active =
                  item.href === '/'
                    ? location === '/' ||
                      location === '/episodes' ||
                      location.startsWith('/episodes/')
                    : location === item.href || location.startsWith(`${item.href}/`)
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
              <div className="relative flex min-w-11 shrink-0 items-center justify-end gap-1.5">
                {/* IG / Frontia-style Paper-Plane Direct Message Entry */}
                <Link
                  href="/chat"
                  aria-label={t('nav.chat', { defaultValue: 'Chat' })}
                  title={t('nav.chat', { defaultValue: 'Chat' })}
                  className={`relative flex size-10 items-center justify-center rounded-pill border-2 transition-colors focus-visible:outline-3 focus-visible:outline-cream ${
                    location === '/chat' || location === '/inbox'
                      ? 'border-marquee bg-marquee text-ink'
                      : 'border-ink-soft bg-ink-soft text-cream-dim hover:border-marquee hover:text-cream'
                  }`}
                >
                  <IconSend size={16} />
                </Link>
                {session?.user && (
                  <div className="relative">
                    <button
                      type="button"
                      aria-label={t('social.nav.notifications')}
                      aria-expanded={notifOpen}
                      onClick={() => {
                        setUserMenuOpen(false)
                        setNotifOpen((open) => {
                          if (!open && unreadCount > 0) {
                            void markNotificationsRead()
                            setUnreadCount(0)
                          }
                          return !open
                        })
                      }}
                      className="relative flex size-10 cursor-pointer items-center justify-center rounded-pill border-2 border-ink-soft bg-ink-soft text-cream-dim transition-colors hover:border-marquee hover:text-cream focus-visible:outline-3 focus-visible:outline-cream"
                    >
                      <IconBell size={17} />
                      {unreadCount > 0 && (
                        <span className="absolute top-1.5 right-1.5 size-2.5 rounded-pill bg-onair ring-2 ring-ink" />
                      )}
                    </button>
                    {notifOpen && (
                      <div className="absolute top-12 right-0 z-50 flex w-80 max-w-[90vw] flex-col gap-2 rounded-card border-2 border-cream/20 bg-ink-soft p-3 shadow-offset-onair">
                        <div className="flex items-center justify-between border-b border-cream/10 pb-2">
                          <strong className="font-display text-caption font-black text-cream">
                            {t('social.nav.notifications')}
                          </strong>
                        </div>
                        {notifications.length === 0 ? (
                          <p className="py-4 text-center text-caption text-cream-dim">
                            {t('social.nav.noNotifications')}
                          </p>
                        ) : (
                          <ul className="flex max-h-72 flex-col gap-1.5 overflow-y-auto [scrollbar-width:thin]">
                            {notifications.slice(0, 12).map((item) => (
                              <li key={item.id}>
                                <Link
                                  href={item.targetUrl}
                                  onClick={() => setNotifOpen(false)}
                                  className="block rounded-lg border border-cream/10 bg-ink p-2.5 text-caption transition-colors hover:border-marquee"
                                >
                                  <span className="font-display font-bold text-marquee">
                                    {item.actorName}
                                  </span>{' '}
                                  <span className="text-cream-dim">
                                    {t(`social.notif.${item.kind}`)}
                                  </span>
                                  {item.preview && (
                                    <p className="mt-0.5 line-clamp-1 text-micro text-cream/80">
                                      {item.preview}
                                    </p>
                                  )}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {session?.user ? (
                  <div className="relative">
                    <button
                      type="button"
                      aria-expanded={userMenuOpen}
                      onClick={() => {
                        setNotifOpen(false)
                        setUserMenuOpen((open) => !open)
                      }}
                      className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-pill font-display text-caption font-bold text-cream focus-visible:outline-3 focus-visible:outline-cream xl:pl-2"
                    >
                      <span className="hidden max-w-24 truncate xl:inline">
                        {session.user.name || t('roles.host')}
                      </span>
                      <img
                        src={
                          !avatarFailed && session.user.image
                            ? session.user.image
                            : assetUrl('avatar.f1-creator', 256)
                        }
                        referrerPolicy="no-referrer"
                        onError={() => setAvatarFailed(true)}
                        alt={t('nav.hostProfileAlt')}
                        className="size-10 rounded-pill border-2 border-marquee object-cover"
                      />
                    </button>
                    {userMenuOpen && (
                      <div className="absolute top-12 right-0 z-50 flex min-w-48 flex-col gap-1 rounded-card border-2 border-cream/20 bg-ink-soft p-1.5 shadow-offset-onair">
                        <Link
                          href="/me"
                          onClick={() => setUserMenuOpen(false)}
                          className="rounded-lg px-3 py-2 font-display text-caption font-bold text-cream hover:bg-marquee hover:text-ink"
                        >
                          {t('social.nav.myProfile')}
                        </Link>
                        <Link
                          href="/episodes/mine"
                          onClick={() => setUserMenuOpen(false)}
                          className="rounded-lg px-3 py-2 font-display text-caption font-bold text-cream hover:bg-cream/10"
                        >
                          {t('social.nav.myWorks')}
                        </Link>
                        <Link
                          href="/settings"
                          onClick={() => setUserMenuOpen(false)}
                          className="rounded-lg px-3 py-2 font-display text-caption font-bold text-cream-dim hover:bg-cream/10 hover:text-cream"
                        >
                          {t('nav.settings')}
                        </Link>
                      </div>
                    )}
                  </div>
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
        {location !== '/studio-preview' && <PwaBanners />}
      </div>
    </InsideAppShell.Provider>
  )
}
