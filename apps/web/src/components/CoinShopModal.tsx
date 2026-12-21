import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import {
  type BillingCurrency,
  type BillingErrorCode,
  type CatalogPack,
  type CatalogResponse,
  claimedCheckinDays,
  formatPackPrice,
  type PackId,
  type WalletView,
} from '../lib/billing.ts'
import { play } from '../sfx/sfx.ts'

export interface CoinShopModalProps {
  open: boolean
  wallet: WalletView | null
  unauthorized?: boolean
  onSignIn?: () => void
  catalog: CatalogResponse | null
  currency: BillingCurrency
  onCurrencyChange: (currency: BillingCurrency) => void
  isClaimingDaily: boolean
  onClaimDaily: () => void
  checkoutPackId: PackId | null
  errorCode: BillingErrorCode | null
  onBuy: (packId: PackId) => void
  onOpenPromo?: () => void
  onClose: () => void
}

const ERROR_KEY = {
  load: 'voice.billing.errorLoad',
  checkin: 'voice.billing.errorCheckin',
  checkout: 'voice.billing.errorCheckout',
  unauthorized: 'voice.billing.errorUnauthorized',
} as const satisfies Record<BillingErrorCode, string>

const CHECKIN_DAYS = [1, 2, 3, 4, 5, 6, 7] as const

export function checkinRewardForDay(day: number, checkin: CatalogResponse['checkin']): number {
  return checkin.dailyCoins + (day === CHECKIN_DAYS.length ? checkin.day7BonusCoins : 0)
}

function PaymentPills({ methods }: { methods: CatalogPack['paymentMethods'] }) {
  const { t } = useTranslation()
  return (
    <span className="flex flex-wrap justify-center gap-1">
      {methods.map((m) => (
        <span
          key={m}
          className="rounded-pill border border-cream/30 px-1.5 py-0.5 text-micro text-cream-dim"
        >
          {m === 'promptpay' ? t('voice.billing.payPromptpay') : t('voice.billing.payCard')}
        </span>
      ))}
    </span>
  )
}

interface BuyButtonProps {
  pack: CatalogPack
  label: string
  loadingPackId: PackId | null
  onBuy: (packId: PackId) => void
  tone: 'marquee' | 'saved' | 'logic'
}

const BUY_TONE_CLASS: Record<BuyButtonProps['tone'], string> = {
  marquee: 'bg-marquee text-ink',
  saved: 'bg-saved text-ink',
  logic: 'bg-logic text-cream',
}

function BuyButton({ pack, label, loadingPackId, onBuy, tone }: BuyButtonProps) {
  const { t } = useTranslation()
  const isLoading = loadingPackId === pack.id
  return (
    <button
      type="button"
      disabled={!pack.available || loadingPackId !== null}
      aria-busy={isLoading}
      onClick={() => {
        play('tap')
        onBuy(pack.id)
      }}
      className={`min-h-11 w-full rounded-pill border-2 border-ink px-3 py-2 font-display text-label font-extrabold shadow-offset-onair transition-transform duration-fast ease-pop active:translate-x-press active:translate-y-press active:shadow-none disabled:opacity-50 disabled:shadow-none motion-reduce:transition-none ${BUY_TONE_CLASS[tone]}`}
    >
      {isLoading
        ? t('voice.billing.buyLoading')
        : pack.available
          ? label
          : t('voice.billing.unavailable')}
    </button>
  )
}

export function CoinShopModal(props: CoinShopModalProps) {
  const { open, wallet, catalog, currency, onClose } = props
  const { t, i18n } = useTranslation()
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const previouslyFocused = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      previouslyFocused?.focus()
    }
  }, [open, onClose])

  if (!open) return null

  const price = (pack: CatalogPack) => formatPackPrice(pack.amount, pack.currency, i18n.language)
  const packs = catalog?.packs ?? []
  const firstTopupEligible = wallet
    ? wallet.firstTopupAvailable
    : Boolean(catalog?.firstTopupAvailable)
  const firstTopup = firstTopupEligible ? packs.find((p) => p.firstTimeOnly) : undefined
  const gridPacks = packs.filter((p) => p.mode === 'payment' && !p.firstTimeOnly)
  const pass = packs.find((p) => p.mode === 'subscription')

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <button
        type="button"
        aria-label={t('common.closeDialog')}
        onClick={onClose}
        className="absolute inset-0 cursor-pointer bg-ink/70"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('voice.billing.shopDialogAria')}
        className="relative flex max-h-[92dvh] w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-t-lg border-3 border-marquee bg-ink p-4 text-cream shadow-float sm:rounded-lg"
      >
        <header className="flex items-center justify-between gap-2">
          <h2 className="font-display text-title font-black text-marquee">
            {t('voice.billing.shopTitle')}
          </h2>
          <div className="flex items-center gap-2">
            <fieldset
              aria-label={t('voice.billing.currencyAria')}
              className="flex rounded-pill border-2 border-ink-soft bg-ink-soft p-0.5"
            >
              {(['thb', 'usd'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={currency === c}
                  onClick={() => props.onCurrencyChange(c)}
                  className={`min-h-11 rounded-pill px-2.5 font-display text-micro font-extrabold ${
                    currency === c ? 'bg-marquee text-ink' : 'text-cream-dim'
                  }`}
                >
                  {c === 'thb' ? t('voice.billing.currencyThb') : t('voice.billing.currencyUsd')}
                </button>
              ))}
            </fieldset>
            <button
              ref={closeRef}
              type="button"
              aria-label={t('common.close')}
              onClick={onClose}
              className="flex size-11 items-center justify-center rounded-pill border-2 border-ink-soft bg-ink-soft font-display text-label font-black text-cream focus-visible:outline-2 focus-visible:outline-marquee"
            >
              ✕
            </button>
          </div>
        </header>

        {props.errorCode && (
          <p
            role="alert"
            className="rounded-md border-2 border-onair bg-ink-soft px-3 py-2 text-small text-onair"
          >
            {t(ERROR_KEY[props.errorCode])}
          </p>
        )}

        {wallet ? (
          <WalletSummary wallet={wallet} />
        ) : props.unauthorized ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border-2 border-marquee bg-ink-soft p-3">
            <p className="text-small text-cream">{t('voice.billing.signInPrompt')}</p>
            {props.onSignIn && (
              <button
                type="button"
                onClick={() => {
                  play('tap')
                  props.onSignIn?.()
                }}
                className="min-h-11 shrink-0 rounded-pill border-2 border-ink bg-marquee px-4 py-2 font-display text-caption font-extrabold text-ink shadow-offset-onair"
              >
                {t('voice.billing.signInGoogleCta')}
              </button>
            )}
          </div>
        ) : (
          <p className="text-small text-cream-dim">{t('voice.billing.loading')}</p>
        )}

        {wallet && catalog && (
          <CheckinStrip
            wallet={wallet}
            checkin={catalog.checkin}
            isClaiming={props.isClaimingDaily}
            onClaim={props.onClaimDaily}
          />
        )}

        {firstTopup && (
          <section className="rounded-card border-3 border-ink bg-marquee p-3 text-ink shadow-offset-drama">
            <span className="rounded-pill bg-onair px-2 py-0.5 font-display text-micro font-extrabold text-cream">
              {t('voice.billing.firstTopupBadge')}
            </span>
            <p className="mt-2 font-display text-lead font-black">
              {t('voice.billing.firstTopupTitle', {
                coins: firstTopup.coins,
                minutes: firstTopup.liveMinutes,
              })}
            </p>
            <p className="mb-2 text-caption font-semibold">
              {t('voice.billing.firstTopupSub', { base: firstTopup.baseCoins })}
            </p>
            <BuyButton
              pack={firstTopup}
              label={t('voice.billing.buy', { price: price(firstTopup) })}
              loadingPackId={props.checkoutPackId}
              onBuy={props.onBuy}
              tone="saved"
            />
          </section>
        )}

        {gridPacks.length > 0 && (
          <section className="flex flex-col gap-2">
            <h3 className="font-display text-label font-extrabold text-cream">
              {t('voice.billing.packsTitle')}
            </h3>
            <ul className="grid grid-cols-3 items-end gap-2 pt-2">
              {gridPacks.map((pack) => (
                <li
                  key={pack.id}
                  className={`flex flex-col items-center gap-1.5 rounded-card border-2 bg-ink-soft p-2 text-center ${
                    pack.popular ? 'border-marquee pt-4 shadow-offset-marquee' : 'border-ink-soft'
                  }`}
                >
                  {pack.popular && (
                    <span className="-mt-7 rounded-pill border-2 border-ink bg-onair px-2 py-0.5 font-display text-micro font-extrabold text-cream">
                      {t('voice.billing.popularBadge')}
                    </span>
                  )}
                  <span className="font-display text-caption font-bold text-cream-dim">
                    {t(`voice.billing.packName.${pack.id}`)}
                  </span>
                  <span className="font-display text-lead font-black text-marquee tabular-nums">
                    {t('voice.billing.packCoins', { coins: pack.coins })}
                  </span>
                  <span className="text-micro text-cream-dim">
                    {t('voice.billing.packMinutes', { minutes: pack.liveMinutes })}
                  </span>
                  {pack.bonusPct > 0 && (
                    <span className="rounded-pill bg-saved px-1.5 py-0.5 font-display text-micro font-extrabold text-ink">
                      {t('voice.billing.packBonus', { pct: pack.bonusPct })}
                    </span>
                  )}
                  <BuyButton
                    pack={pack}
                    label={price(pack)}
                    loadingPackId={props.checkoutPackId}
                    onBuy={props.onBuy}
                    tone={pack.popular ? 'marquee' : 'saved'}
                  />
                  <PaymentPills methods={pack.paymentMethods} />
                </li>
              ))}
            </ul>
          </section>
        )}

        {pass && (
          <section className="flex items-center gap-3 rounded-card border-2 border-logic bg-ink-soft p-3">
            <div className="min-w-0 flex-1">
              <p className="font-display text-label font-black text-cream">
                {t(`voice.billing.packName.${pass.id}`)} ·{' '}
                {t('voice.billing.passPrice', { price: price(pass) })}
              </p>
              <p className="text-micro text-cream-dim">
                {wallet?.passActiveUntil
                  ? t('voice.billing.passActive', {
                      date: new Date(wallet.passActiveUntil).toLocaleDateString(i18n.language),
                    })
                  : t('voice.billing.passPerks', { coins: pass.coins })}
              </p>
              <PaymentPills methods={pass.paymentMethods} />
            </div>
            <div className="w-28 shrink-0">
              <BuyButton
                pack={pass}
                label={price(pass)}
                loadingPackId={props.checkoutPackId}
                onBuy={props.onBuy}
                tone="logic"
              />
            </div>
          </section>
        )}

        {props.onOpenPromo && (
          <button
            type="button"
            onClick={props.onOpenPromo}
            className="mx-auto min-h-11 rounded-pill border-2 border-dashed border-marquee px-4 py-2 font-display text-caption font-extrabold text-marquee hover:bg-ink-soft"
          >
            {t('promo.shopLink')}
          </button>
        )}

        <p className="text-center text-micro text-cream-dim">{t('voice.billing.reassurance')}</p>
      </div>
    </div>
  )
}

function WalletSummary({ wallet }: { wallet: WalletView }) {
  const { t } = useTranslation()
  return (
    <section className="grid grid-cols-3 gap-2 rounded-card border-2 border-ink-soft bg-ink-soft p-3">
      <div className="flex flex-col">
        <span className="text-micro text-cream-dim">{t('voice.billing.walletTotal')}</span>
        <span className="font-display text-heading font-black text-marquee tabular-nums">
          🪙 {wallet.totalBalance}
        </span>
        <span className="text-micro text-cream-dim">
          {t('voice.billing.liveMinutes', { minutes: wallet.liveMinutesRemaining })}
        </span>
      </div>
      <div className="flex flex-col justify-center border-l-2 border-ink pl-2">
        <span className="font-display text-lead font-black tabular-nums">{wallet.paidBalance}</span>
        <span className="text-micro text-saved">{t('voice.billing.paidBalance')}</span>
      </div>
      <div className="flex flex-col justify-center border-l-2 border-ink pl-2">
        <span className="font-display text-lead font-black tabular-nums">
          {wallet.promoBalance}
        </span>
        <span className="text-micro text-chaos">{t('voice.billing.promoBalance')}</span>
      </div>
    </section>
  )
}

interface CheckinStripProps {
  wallet: WalletView
  checkin: CatalogResponse['checkin']
  isClaiming: boolean
  onClaim: () => void
}

function CheckinStrip({ wallet, checkin, isClaiming, onClaim }: CheckinStripProps) {
  const { t } = useTranslation()
  const claimed = claimedCheckinDays(wallet)
  const nextDay = claimed + 1

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between">
        <h3 className="font-display text-label font-extrabold">
          {t('voice.billing.checkinTitle')}
        </h3>
        <span className="text-micro text-cream-dim">
          {t('voice.billing.checkinStreak', { streak: claimed })}
        </span>
      </div>
      <ol className="grid grid-cols-7 gap-1">
        {CHECKIN_DAYS.map((day) => {
          const isDone = day <= claimed
          const isNext = wallet.canClaimDaily && day === nextDay
          const isGift = day === CHECKIN_DAYS.length
          return (
            <li
              key={day}
              aria-current={isNext ? 'step' : undefined}
              className={`flex flex-col items-center gap-0.5 rounded-md border-2 py-1.5 ${
                isDone
                  ? 'border-saved bg-saved text-ink'
                  : isNext
                    ? 'border-marquee bg-ink-soft text-marquee'
                    : 'border-ink-soft bg-ink-soft text-cream-dim'
              }`}
            >
              <span className="text-micro">{t('voice.billing.checkinDay', { day })}</span>
              <span aria-hidden="true">{isDone ? '✓' : isGift ? '🎁' : '🪙'}</span>
              <span className="font-display text-micro font-extrabold tabular-nums">
                {t('voice.billing.checkinReward', { coins: checkinRewardForDay(day, checkin) })}
              </span>
            </li>
          )
        })}
      </ol>
      <button
        type="button"
        disabled={!wallet.canClaimDaily || isClaiming}
        aria-busy={isClaiming}
        onClick={() => {
          play('tap')
          onClaim()
        }}
        className="min-h-11 rounded-pill border-2 border-ink bg-saved px-4 py-2 font-display text-label font-extrabold text-ink shadow-offset-marquee transition-transform duration-fast ease-pop active:translate-x-press active:translate-y-press active:shadow-none disabled:bg-ink-soft disabled:text-cream-dim disabled:shadow-none motion-reduce:transition-none"
      >
        {wallet.canClaimDaily
          ? t('voice.billing.checkinClaim', { coins: checkinRewardForDay(nextDay, checkin) })
          : t('voice.billing.checkinClaimed')}
      </button>
    </section>
  )
}
