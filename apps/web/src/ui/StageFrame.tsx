import { assetUrl } from '@ep/assets'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'wouter'
import { CoinEnergyBar } from '../components/CoinEnergyBar.tsx'
import { CoinShopModal } from '../components/CoinShopModal.tsx'
import { PromoCodeModal } from '../components/PromoCodeModal.tsx'
import { VipClubModal } from '../components/VipClubModal.tsx'
import { PhoneBottomNav } from '../features/phone-hub/PhoneBottomNav.tsx'
import { signIn, useSession } from '../lib/auth-client.ts'
import { findStoredRoomBearerToken } from '../lib/voiceClone.ts'
import { useCoinWallet } from '../voice/useCoinWallet.ts'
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
  const { t, i18n } = useTranslation()
  const { data: session } = useSession()
  const [storedRoomToken] = useState(findStoredRoomBearerToken)
  const billing = useCoinWallet({
    enabled: !hideNav,
    playerToken: storedRoomToken,
    apiBase: '',
    defaultCurrency: i18n.language.startsWith('th') ? 'thb' : 'usd',
  })

  const handleGoogleSignIn = () => {
    void signIn.social({
      provider: 'google',
      callbackURL: typeof window !== 'undefined' ? window.location.href : '/',
    })
  }

  return (
    <div className="flex min-h-dvh w-full flex-col bg-ink text-cream">
      {!hideNav && (
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b-2 border-ink-soft bg-ink/95 px-5 py-3 backdrop-blur-sm">
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="font-display text-title font-black italic tracking-tight text-marquee"
            >
              {t('app.wordmark')}
            </Link>
            <button
              type="button"
              onClick={billing.openPromoModal}
              className="min-h-11 rounded-pill border-2 border-marquee bg-ink-soft px-3 py-1.5 font-display text-caption font-extrabold text-marquee transition-colors hover:bg-marquee hover:text-ink"
            >
              {t('promo.openButton')}
            </button>
          </div>

          <nav
            aria-label={t('nav.primaryLabel')}
            className="hidden items-center gap-1 rounded-pill border-2 border-ink-soft bg-ink-soft p-1 md:flex"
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
            <button
              type="button"
              onClick={billing.openVipModal}
              className="min-h-11 rounded-pill border-2 border-ink-soft bg-ink-soft px-3 py-1.5 font-display text-caption font-extrabold text-marquee transition-colors hover:border-marquee"
            >
              {t('phoneHub.vipBadge', { ns: 'settings' })}
            </button>
            <CoinEnergyBar
              totalCoins={billing.wallet?.totalBalance ?? 100}
              liveMinutes={billing.wallet?.liveMinutesRemaining ?? 10}
              canClaimDaily={billing.wallet?.canClaimDaily ?? false}
              onOpenShop={billing.openCoinShop}
            />
            <LanguageSwitcher compact />
            {session?.user ? (
              <Link
                href="/settings"
                className="flex min-h-11 items-center gap-2 rounded-pill border-2 border-ink-soft bg-ink-soft px-3 py-1.5 font-display text-caption font-bold text-cream hover:border-marquee"
              >
                <span className="max-w-28 truncate">{session.user.name || t('roles.host')}</span>
                <img
                  src={session.user.image || assetUrl('avatar.f1-creator', 256)}
                  alt={t('nav.hostProfileAlt')}
                  className="size-8 rounded-pill border-2 border-marquee object-cover"
                />
              </Link>
            ) : (
              <button
                type="button"
                onClick={handleGoogleSignIn}
                className="min-h-11 rounded-pill border-2 border-ink bg-saved px-3.5 py-1.5 font-display text-caption font-extrabold text-ink shadow-offset-marquee"
              >
                {t('voice.billing.signInGoogleCta')}
              </button>
            )}
          </div>
        </header>
      )}

      <main
        className={
          fullBleed ? 'flex flex-1 flex-col' : 'mx-auto w-full max-w-6xl flex-1 p-5 pb-24 md:pb-5'
        }
      >
        {children}
      </main>

      {!hideNav && <PhoneBottomNav />}

      {!hideNav && (
        <CoinShopModal
          open={billing.coinShopOpen}
          wallet={billing.wallet}
          unauthorized={billing.walletUnauthorized}
          onSignIn={handleGoogleSignIn}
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
