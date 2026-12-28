import { type AssetId, assetUrl, hasAsset } from '@ep/assets'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  type BillingCurrency,
  type BillingErrorCode,
  type CatalogPack,
  type CatalogResponse,
  formatPackPrice,
  type PackId,
  type WalletView,
} from '../lib/billing.ts'
import { play } from '../sfx/sfx.ts'
import { Bone, Bones } from '../ui/Bones.tsx'
import { Sticker } from '../ui/Sticker.tsx'

export interface CoinShopModalProps {
  open: boolean
  wallet: WalletView | null
  unauthorized?: boolean
  onSignIn?: () => void
  catalog: CatalogResponse | null
  currency: BillingCurrency
  onCurrencyChange: (currency: BillingCurrency) => void
  isClaimingDaily: boolean
  isClaimingPassDaily?: boolean
  onClaimDaily: () => void
  onClaimPassDaily?: () => void
  /** Whether coins can buy live talk right now. */
  liveTalkEnabled: boolean
  checkoutPackId: PackId | null
  errorCode: BillingErrorCode | null
  onBuy: (packId: PackId) => void
  onOpenPromo?: () => void
  onOpenVip?: () => void
  onClose: () => void
}

const ERROR_KEY = {
  load: 'voice.billing.errorLoad',
  checkin: 'voice.billing.errorCheckin',
  checkout: 'voice.billing.errorCheckout',
  unauthorized: 'voice.billing.errorUnauthorized',
} as const satisfies Record<BillingErrorCode, string>

export function checkinRewardForDay(day: number, checkin: CatalogResponse['checkin']): number {
  return checkin.dailyCoins + (day === 7 ? checkin.day7BonusCoins : 0)
}

export function CoinShopModal(props: CoinShopModalProps) {
  const { open, wallet, catalog, currency, onClose } = props
  const { t, i18n } = useTranslation()
  const closeRef = useRef<HTMLButtonElement>(null)
  const [tab, setTab] = useState<'coins' | 'pass'>('coins')
  const [selectedPackId, setSelectedPackId] = useState<PackId | null>(null)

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

  const packs = catalog?.packs ?? []
  const firstTopupEligible = wallet
    ? wallet.firstTopupAvailable
    : Boolean(catalog?.firstTopupAvailable)
  const firstTopup = firstTopupEligible ? packs.find((p) => p.firstTimeOnly) : undefined
  const coinRows = useMemo(
    () => packs.filter((p) => p.mode === 'payment' && !p.firstTimeOnly),
    [packs],
  )
  const pass = packs.find((p) => p.mode === 'subscription')

  const selectedPack =
    (selectedPackId
      ? (coinRows.find((p) => p.id === selectedPackId) ??
        (firstTopup?.id === selectedPackId ? firstTopup : undefined))
      : undefined) ??
    firstTopup ??
    coinRows.find((p) => p.popular) ??
    coinRows[0]

  if (!open) return null

  const price = (pack: CatalogPack) => formatPackPrice(pack.amount, pack.currency, i18n.language)
  const vip = wallet?.vip
  const vipLevel = vip?.level ?? 0
  const lifetimePts = vip?.lifetimePoints ?? 0
  const nextPts = vip?.nextLevelPoints ?? null
  const vipPct = nextPts ? Math.min(100, Math.round((lifetimePts / nextPts) * 100)) : 100

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <button
        type="button"
        aria-label={t('common.closeDialog')}
        onClick={onClose}
        className="absolute inset-0 cursor-pointer bg-ink/75"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('voice.billing.shopDialogAria')}
        className="relative flex max-h-[92dvh] w-full max-w-lg flex-col gap-3 overflow-y-auto rounded-t-lg border-3 border-marquee bg-ink p-4 text-cream shadow-float sm:rounded-lg"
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
                  className={`min-h-11 rounded-pill px-2.5 font-display text-caption font-extrabold ${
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
              className="flex size-11 items-center justify-center rounded-pill border-2 border-ink-soft bg-ink-soft font-display text-label font-black text-cream"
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

        {vip && (
          <button
            type="button"
            onClick={() => {
              play('tap')
              props.onOpenVip?.()
            }}
            className="flex flex-col gap-1.5 rounded-card border-2 border-ink-soft bg-ink-soft p-3 text-left transition-colors hover:border-marquee"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-caption font-extrabold text-cream">
                {t(`voice.vip.rankName.lv${vipLevel}` as 'voice.vip.rankName.lv0')}
              </span>
              <span className="font-display text-caption font-bold text-marquee">
                {t('voice.vip.viewPerksLink')} →
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-pill bg-ink">
              <div className="h-full bg-marquee" style={{ width: `${vipPct}%` }} />
            </div>
            <div className="flex items-center justify-between text-caption text-cream-dim">
              <span className="tabular-nums">
                {nextPts === null
                  ? t('voice.vip.pointsCount', { pts: lifetimePts })
                  : t('voice.vip.pointsProgress', { current: lifetimePts, target: nextPts })}
              </span>
              <span>
                {nextPts === null
                  ? t('voice.vip.maxRankReached')
                  : t('voice.vip.pointsToNext', { need: Math.max(0, nextPts - lifetimePts) })}
              </span>
            </div>
          </button>
        )}

        {/* Auth Prompt OR Option A Split Wallet (Gold Coins vs Play Bonus vs AI Trial) + Daily Check-in */}
        {wallet ? (
          <div className="flex flex-col gap-2 rounded-card border-2 border-ink-soft bg-ink-soft px-3 py-2">
            <div className="grid grid-cols-3 gap-1.5 text-center">
              <div className="rounded-md bg-ink px-2 py-1.5">
                <p className="font-display text-micro font-extrabold text-marquee">
                  {t('voice.billing.goldLabel')}
                </p>
                <p className="font-display text-lead font-black text-marquee tabular-nums">
                  {wallet.paidBalance}
                </p>
                <p className="text-micro text-cream-dim">{t('voice.billing.goldScope')}</p>
              </div>
              <div className="rounded-md bg-ink px-2 py-1.5">
                <p className="font-display text-micro font-extrabold text-saved">
                  {t('voice.billing.playBonusLabel')}
                </p>
                <p className="font-display text-lead font-black text-saved tabular-nums">
                  {wallet.promoBalance}
                </p>
                <p className="text-micro text-cream-dim">{t('voice.billing.playBonusScope')}</p>
              </div>
              <div className="rounded-md bg-ink px-2 py-1.5">
                <p className="font-display text-micro font-extrabold text-cream">
                  {t('voice.billing.aiTrialLabel')}
                </p>
                <p className="font-display text-lead font-black text-cream tabular-nums">
                  {wallet.aiTrialBalance}
                </p>
                <p className="text-micro text-cream-dim">{t('voice.billing.aiTrialScope')}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sticker id="coin.mic-39" size="sm" />
                {props.liveTalkEnabled && (
                  <span className="text-caption text-cream-dim">
                    {t('voice.billing.liveMinutes', { minutes: wallet.liveMinutesRemaining })}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                {wallet.vip?.canClaimPassDaily && props.onClaimPassDaily && (
                  <button
                    type="button"
                    disabled={props.isClaimingPassDaily}
                    onClick={() => {
                      play('tap')
                      props.onClaimPassDaily?.()
                    }}
                    className="min-h-11 rounded-pill border-2 border-ink bg-logic px-3 py-1 font-display text-caption font-extrabold text-cream"
                  >
                    {t('voice.billing.passDailyClaim')}
                  </button>
                )}
                <button
                  type="button"
                  disabled={!wallet.canClaimDaily || props.isClaimingDaily}
                  onClick={() => {
                    play('tap')
                    props.onClaimDaily()
                  }}
                  className="min-h-11 rounded-pill border-2 border-ink bg-saved px-3 py-1 font-display text-caption font-extrabold text-ink disabled:bg-ink disabled:text-cream-dim"
                >
                  {wallet.canClaimDaily
                    ? t('voice.billing.checkinQuickBtn', {
                        coins: catalog?.checkin.dailyCoins ?? 20,
                      })
                    : t('voice.billing.checkinClaimedShort')}
                </button>
              </div>
            </div>
          </div>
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
                {t('home.signIn', { ns: 'entry' })}
              </button>
            )}
          </div>
        ) : (
          !props.errorCode && (
            <Bones label={t('voice.billing.loading')} className="flex flex-col gap-2">
              <Bone className="h-9 w-1/3" />
              <Bone className="h-4 w-2/3" />
            </Bones>
          )
        )}

        {catalog && (
          <>
            <div role="tablist" className="grid grid-cols-2 gap-2">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'coins'}
                onClick={() => setTab('coins')}
                className={`min-h-11 rounded-pill border-2 font-display text-caption font-extrabold ${
                  tab === 'coins'
                    ? 'border-ink bg-marquee text-ink'
                    : 'border-ink-soft bg-ink-soft text-cream-dim'
                }`}
              >
                {t('voice.billing.tabCoins')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'pass'}
                onClick={() => setTab('pass')}
                className={`min-h-11 rounded-pill border-2 font-display text-caption font-extrabold ${
                  tab === 'pass'
                    ? 'border-ink bg-logic text-cream'
                    : 'border-ink-soft bg-ink-soft text-cream-dim'
                }`}
              >
                {t('voice.billing.tabPass')}
              </button>
            </div>

            {tab === 'coins' ? (
              <>
                <ul className="flex flex-col gap-2">
                  {firstTopup && (
                    <PackRow
                      liveTalkEnabled={props.liveTalkEnabled}
                      pack={firstTopup}
                      selected={selectedPack?.id === firstTopup.id}
                      priceLabel={price(firstTopup)}
                      onSelect={() => setSelectedPackId(firstTopup.id)}
                    />
                  )}
                  {coinRows.map((pack) => (
                    <PackRow
                      liveTalkEnabled={props.liveTalkEnabled}
                      key={pack.id}
                      pack={pack}
                      selected={selectedPack?.id === pack.id}
                      priceLabel={price(pack)}
                      onSelect={() => setSelectedPackId(pack.id)}
                    />
                  ))}
                </ul>

                {selectedPack && (
                  <button
                    type="button"
                    disabled={!selectedPack.available || props.checkoutPackId !== null}
                    aria-busy={props.checkoutPackId === selectedPack.id}
                    onClick={() => {
                      play('tap')
                      props.onBuy(selectedPack.id)
                    }}
                    className="sticky bottom-0 z-10 min-h-12 w-full rounded-pill border-3 border-ink bg-marquee px-4 py-3 font-display text-lead font-black text-ink shadow-offset-onair transition-transform active:translate-y-press disabled:bg-ink-soft disabled:text-cream-dim disabled:shadow-none"
                  >
                    {props.checkoutPackId === selectedPack.id
                      ? t('voice.billing.buyLoading')
                      : t('voice.billing.paySelectedCta', {
                          price: price(selectedPack),
                          coins: selectedPack.coins,
                        })}
                  </button>
                )}
              </>
            ) : (
              pass && (
                <section className="flex flex-col gap-3 rounded-card border-2 border-logic bg-ink-soft p-4">
                  <div className="flex items-center gap-3">
                    {hasAsset('coin.pass-99') && (
                      <img
                        src={assetUrl('coin.pass-99', 256)}
                        alt={t('voice.billing.packName.pass_99')}
                        className="size-16 shrink-0 object-contain"
                      />
                    )}
                    <div>
                      <p className="font-display text-lead font-black text-cream">
                        {t('voice.billing.packName.pass_99')} ·{' '}
                        {t('voice.billing.passPrice', { price: price(pass) })}
                      </p>
                      <p className="text-caption text-marquee">
                        {t('voice.billing.passWelkinSub')}
                      </p>
                    </div>
                  </div>
                  <ul className="flex flex-col gap-1.5 text-small text-cream-dim">
                    <li>• {t('voice.billing.passBullet1')}</li>
                    <li>• {t('voice.billing.passBullet2')}</li>
                    <li>• {t('voice.billing.passBullet3')}</li>
                  </ul>
                  <button
                    type="button"
                    disabled={!pass.available || props.checkoutPackId !== null}
                    onClick={() => {
                      play('tap')
                      props.onBuy(pass.id)
                    }}
                    className="min-h-12 w-full rounded-pill border-3 border-ink bg-logic px-4 py-3 font-display text-lead font-black text-cream shadow-offset-marquee disabled:opacity-55"
                  >
                    {props.checkoutPackId === pass.id
                      ? t('voice.billing.buyLoading')
                      : t('voice.billing.buy', { price: price(pass) })}
                  </button>
                </section>
              )
            )}
          </>
        )}

        {props.onOpenPromo && (
          <button
            type="button"
            onClick={props.onOpenPromo}
            className="mx-auto min-h-11 rounded-pill border-2 border-dashed border-marquee px-4 py-1.5 font-display text-caption font-extrabold text-marquee hover:bg-ink-soft"
          >
            {t('promo.shopLink')}
          </button>
        )}

        <p className="text-center text-caption text-cream-dim">
          {t('voice.billing.allPurposeNote')}
        </p>
      </div>
    </div>
  )
}

function PackRow({
  pack,
  selected,
  liveTalkEnabled,
  priceLabel,
  onSelect,
}: {
  pack: CatalogPack
  selected: boolean
  liveTalkEnabled: boolean
  priceLabel: string
  onSelect: () => void
}) {
  const { t } = useTranslation()
  const assetKey = (pack.assetId ?? 'coin.mic-39') as AssetId
  const iconUrl = hasAsset(assetKey) ? assetUrl(assetKey, 256) : null

  return (
    <li>
      <button
        type="button"
        onClick={() => {
          play('tap')
          onSelect()
        }}
        aria-pressed={selected}
        className={`flex w-full items-center justify-between gap-3 rounded-card border-2 px-3 py-2.5 text-left transition-colors ${
          selected
            ? 'border-marquee bg-ink-soft shadow-offset-marquee'
            : 'border-ink-soft bg-ink-soft/60 hover:border-cream/40'
        }`}
      >
        <div className="flex min-w-0 items-center gap-3">
          {iconUrl && (
            <img
              src={iconUrl}
              alt=""
              aria-hidden="true"
              className="size-12 shrink-0 object-contain"
            />
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-display text-label font-black text-cream">
                {t(`voice.billing.packName.${pack.id}`)}
              </span>
              {pack.firstTimeOnly && (
                <span className="rounded-pill bg-onair px-2 py-0.5 font-display text-caption font-extrabold text-cream">
                  {t('voice.billing.firstTopupBadge')}
                </span>
              )}
              {pack.popular && (
                <span className="rounded-pill bg-onair px-2 py-0.5 font-display text-caption font-extrabold text-cream">
                  {t('voice.billing.popularBadge')}
                </span>
              )}
              {pack.bestValue && (
                <span className="rounded-pill bg-saved px-2 py-0.5 font-display text-caption font-extrabold text-ink">
                  {t('voice.billing.bestValueBadge')}
                </span>
              )}
              {pack.bonusPct > 0 && !pack.firstTimeOnly && (
                <span className="rounded-pill bg-saved/20 px-1.5 py-0.5 font-display text-caption font-extrabold text-saved">
                  +{pack.bonusPct}%
                </span>
              )}
            </div>
            <p className="text-caption text-cream-dim">
              <strong className="text-marquee tabular-nums">
                {t('voice.billing.packCoins', { coins: pack.coins })}
              </strong>
              {liveTalkEnabled &&
                ` · ${t('voice.billing.packMinutes', { minutes: pack.liveMinutes })}`}
              {pack.unlocksVipLevel
                ? ` · ${t('voice.billing.unlocksVipShort', { lvl: pack.unlocksVipLevel })}`
                : ''}
            </p>
          </div>
        </div>
        <span
          className={`shrink-0 rounded-pill border-2 px-3 py-1.5 font-display text-caption font-black tabular-nums ${
            selected ? 'border-ink bg-cream text-ink' : 'border-cream/30 bg-ink text-cream'
          }`}
        >
          {priceLabel}
        </span>
      </button>
    </li>
  )
}
