import { assetUrl } from '@ep/assets'
import { motion } from 'motion/react'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useSearch } from 'wouter'
import { CoinEnergyBar } from '../components/CoinEnergyBar.tsx'
import { CoinShopModal } from '../components/CoinShopModal.tsx'
import { PromoCodeModal } from '../components/PromoCodeModal.tsx'
import { VipClubModal } from '../components/VipClubModal.tsx'
import { loginPath } from '../features/entry/returnPath.ts'
import { PhoneBottomNav } from '../features/phone-hub/PhoneBottomNav.tsx'
import { useLiveTalkEnabled } from '../features/room-setup/useLiveTalkEnabled.ts'
import { useSession } from '../lib/auth-client.ts'
import { findStoredRoomBearerToken } from '../lib/voiceClone.ts'
import { useCoinWallet } from '../voice/useCoinWallet.ts'
import { BrandLogo } from './BrandLogo.tsx'
import { LanguageSwitcher } from './LanguageSwitcher.tsx'
import { Sticker } from './Sticker.tsx'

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

const DOCK_BUTTON_CLASS =
  'min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-pill border-2 border-ink-soft bg-ink-soft px-3 font-display text-caption font-bold whitespace-nowrap text-marquee transition-colors hover:border-marquee focus-visible:outline-3 focus-visible:outline-cream'

export function StageFrame({ children, fullBleed = false, hideNav = false }: StageFrameProps) {
  const [location, navigate] = useLocation()
  const search = useSearch()
  const { t, i18n } = useTranslation()
  const { data: session } = useSession()
  const [storedRoomToken] = useState(findStoredRoomBearerToken)
  const billing = useCoinWallet({
    enabled: !hideNav,
    playerToken: storedRoomToken,
    apiBase: '',
    defaultCurrency: i18n.language.startsWith('th') ? 'thb' : 'usd',
  })

  const liveTalkEnabled = useLiveTalkEnabled()
  const signInPath = loginPath(search ? `${location}?${search}` : location)

  return (
    <div className="flex min-h-dvh w-full flex-col bg-ink text-cream">
      {!hideNav && (
        <motion.header
          layoutRoot
          className="sticky top-3 z-30 mx-auto mt-3 flex w-[calc(100%-1.5rem)] max-w-6xl items-center justify-between gap-2 rounded-pill border-2 border-ink-soft bg-ink/90 p-1.5 pl-3 shadow-float backdrop-blur-md"
        >
          <Link
            href="/"
            className="-ml-2 inline-flex min-h-11 shrink-0 items-center rounded-pill pr-1 pl-2 focus-visible:outline-3 focus-visible:outline-cream"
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
            {/* Below lg both stay reachable from inside the coin shop. */}
            <button
              type="button"
              onClick={billing.openPromoModal}
              className={`${DOCK_BUTTON_CLASS} hidden lg:inline-flex`}
            >
              {t('promo.openButton')}
            </button>
            <button
              type="button"
              onClick={billing.openVipModal}
              className={`${DOCK_BUTTON_CLASS} hidden lg:inline-flex`}
            >
              {t('phoneHub.vipBadge', { ns: 'settings' })}
            </button>
            {billing.wallet ? (
              <CoinEnergyBar
                totalCoins={billing.wallet.totalBalance}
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
            <LanguageSwitcher compact />
            {session?.user ? (
              <Link
                href="/settings"
                className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-pill font-display text-caption font-bold text-cream focus-visible:outline-3 focus-visible:outline-cream xl:pl-3"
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
            ) : (
              <Link
                href={signInPath}
                className="inline-flex min-h-11 items-center rounded-pill bg-saved px-3.5 font-display text-caption font-bold whitespace-nowrap text-ink transition-colors hover:bg-cream focus-visible:outline-3 focus-visible:outline-cream"
              >
                {t('home.signIn', { ns: 'entry' })}
              </Link>
            )}
          </div>
        </motion.header>
      )}

      <main
        className={
          fullBleed
            ? 'flex flex-1 flex-col'
            : 'mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-28 sm:px-6 md:pb-10'
        }
      >
        {children}
      </main>

      {!hideNav && <PhoneBottomNav />}

      {!hideNav && (
        <CoinShopModal
          open={billing.coinShopOpen}
          wallet={billing.wallet}
          liveTalkEnabled={liveTalkEnabled}
          unauthorized={billing.walletUnauthorized}
          onSignIn={() => navigate(signInPath)}
          catalog={billing.catalog}
          currency={billing.currency}
          onCurrencyChange={billing.setCurrency}
          isClaimingDaily={billing.isClaimingDaily}
          isClaimingPassDaily={billing.isClaimingPassDaily}
          onClaimDaily={() => void billing.claimDailyCheckin()}
          onClaimPassDaily={() => void billing.claimPassDaily()}
          checkoutPackId={billing.checkoutPackId}
          errorCode={billing.billingError}
          onBuy={(packId) => void billing.startCheckout(packId, billing.currency)}
          onOpenPromo={billing.openPromoModal}
          onOpenVip={billing.openVipModal}
          onClose={billing.closeCoinShop}
        />
      )}
      {!hideNav && (
        <VipClubModal
          open={billing.vipModalOpen}
          vip={billing.wallet?.vip ?? null}
          tiers={billing.catalog?.vipTiers ?? []}
          onClose={billing.closeVipModal}
        />
      )}
      {!hideNav && (
        <PromoCodeModal
          open={billing.promoModalOpen}
          onRedeem={billing.redeemPromoCode}
          onClose={billing.closePromoModal}
        />
      )}
    </div>
  )
}
