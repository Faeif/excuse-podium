import { useTranslation } from 'react-i18next'
import { play } from '../sfx/sfx.ts'
import { Sticker } from '../ui/Sticker.tsx'

export type CoinMeterState = 'healthy' | 'low' | 'critical'

/** Visual tank is full at this many coins; balances above it still show the true count. */
export const COIN_METER_FULL = 100
const HEALTHY_MIN_COINS = 30
const LOW_MIN_COINS = 10
const SEGMENTS = 10

export function getCoinMeterState(coins: number): CoinMeterState {
  if (coins >= HEALTHY_MIN_COINS) return 'healthy'
  if (coins >= LOW_MIN_COINS) return 'low'
  return 'critical'
}

export function countFilledSegments(coins: number): number {
  const ratio = Math.max(0, Math.min(COIN_METER_FULL, coins)) / COIN_METER_FULL
  return Math.ceil(ratio * SEGMENTS)
}

const FILL_CLASS: Record<CoinMeterState, string> = {
  healthy: 'bg-marquee',
  low: 'bg-drama',
  critical: 'bg-onair animate-pulse motion-reduce:animate-none',
}

export interface CoinEnergyBarProps {
  totalCoins: number
  paidCoins?: number
  promoCoins?: number
  /** Null when live talk is switched off, so coins are not priced in minutes nobody can use. */
  liveMinutes: number | null
  canClaimDaily: boolean
  onOpenShop: () => void
}

export function CoinEnergyBar({
  totalCoins,
  paidCoins,
  promoCoins,
  liveMinutes,
  canClaimDaily,
  onOpenShop,
}: CoinEnergyBarProps) {
  const { t } = useTranslation()
  const state = getCoinMeterState(totalCoins)
  const filled = countFilledSegments(totalCoins)
  const hasSplit = paidCoins !== undefined && promoCoins !== undefined
  const detailLabel = hasSplit
    ? t('voice.billing.coinPillAriaDetail', {
        coins: totalCoins,
        paid: paidCoins,
        promo: promoCoins,
      })
    : null

  return (
    <button
      type="button"
      data-meter-state={state}
      title={detailLabel ?? undefined}
      aria-label={[
        liveMinutes === null
          ? (detailLabel ?? t('voice.billing.coinPillAriaPlain', { coins: totalCoins }))
          : t('voice.billing.coinPillAria', { coins: totalCoins, minutes: liveMinutes }),
        canClaimDaily ? t('voice.billing.dailyDotAria') : '',
      ]
        .filter(Boolean)
        .join(' · ')}
      onClick={() => {
        play('tap')
        onOpenShop()
      }}
      className={`relative flex min-h-11 shrink-0 items-center gap-2 rounded-pill border-3 bg-ink/90 px-3 py-1 text-cream transition-transform duration-fast ease-pop hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-marquee active:translate-y-press motion-reduce:transition-none ${
        state === 'critical' ? 'border-onair' : 'border-ink'
      }`}
    >
      <Sticker id="coin.mic-39" size="sm" />
      <span className="flex flex-col items-start leading-none">
        <span className="font-display text-label font-black tabular-nums">{totalCoins}</span>
        {liveMinutes !== null && (
          <span className="hidden font-display text-micro text-cream-dim sm:inline">
            {t('voice.billing.minutesLeft', { minutes: liveMinutes })}
          </span>
        )}
      </span>
      <span aria-hidden="true" className="hidden w-20 gap-px lg:flex">
        {Array.from({ length: SEGMENTS }, (_, i) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed-length static segment list
            key={i}
            className={`h-2.5 flex-1 rounded-sm ${i < filled ? FILL_CLASS[state] : 'bg-ink-soft'}`}
          />
        ))}
      </span>
      {canClaimDaily && (
        <span
          aria-hidden="true"
          className="absolute -top-1 -right-1 size-3 rounded-pill border-2 border-ink bg-saved"
        />
      )}
    </button>
  )
}
