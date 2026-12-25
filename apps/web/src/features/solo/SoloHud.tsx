import type { SoloTurnResponse } from '@ep/contracts'
import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { Pill } from '../../ui/Pill.tsx'
import { AppIcon } from './phone/AppIcon.tsx'

/** What the player has with them. */
export type Carried = 'bag' | 'map' | 'phone'

const FILL = ['bg-drama', 'bg-chaos', 'bg-logic'] as const
const VALUE = ['text-drama', 'text-chaos', 'text-logic'] as const

function TakeOut({
  label,
  count = 0,
  picture,
  onClick,
}: {
  label: string
  count?: number | undefined
  picture: ReactNode
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-label={count > 0 ? `${label} ${count}` : label}
      onClick={onClick}
      className="relative size-11 shrink-0 cursor-pointer rounded-md transition-transform hover:-translate-y-0.5 focus-visible:outline-3 focus-visible:outline-cream active:scale-95"
    >
      {picture}
      {count > 0 && (
        <motion.span
          key={count}
          initial={{ scale: 2 }}
          animate={{ scale: 1 }}
          className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-pill bg-onair px-1 font-display text-caption font-bold text-cream tabular-nums"
        >
          {count}
        </motion.span>
      )}
    </button>
  )
}

/** Where the player is in the story and how close each meter is to its goal. */
export function SoloHud({
  home,
  turn,
  soundOn,
  onToggleSound,
  carries,
  onTakeOut,
}: {
  /** Where leaving goes, if this is the place to leave from. */
  home?: string | undefined
  turn: SoloTurnResponse
  soundOn: boolean
  onToggleSound: () => void
  carries?: { bag: number; hasMap: boolean }
  onTakeOut?: (what: Carried) => void
}) {
  const { t } = useTranslation('solo')
  const { now, total } = turn.act
  return (
    <header className="relative z-20 flex flex-col gap-2 p-3 md:flex-row md:items-start md:justify-between md:p-5">
      <div className="flex items-center justify-between gap-2 md:order-2">
        {total > 1 && <Pill tone="marquee">{t('act', { now, total })}</Pill>}
        <h1 className="min-w-0 flex-1 truncate font-display text-label font-bold text-cream md:max-w-sm">
          {turn.title}
        </h1>
        {onTakeOut && (
          <>
            <TakeOut
              label={t('bag.title')}
              count={carries?.bag}
              picture={<AppIcon id="bag" />}
              onClick={() => onTakeOut('bag')}
            />
            {carries?.hasMap && (
              <TakeOut
                label={t('map.title')}
                picture={<AppIcon id="map" />}
                onClick={() => onTakeOut('map')}
              />
            )}
            <TakeOut
              label={t('phone.mine')}
              picture={<AppIcon id="chats" />}
              onClick={() => onTakeOut('phone')}
            />
          </>
        )}
        <Button variant="secondary" size="sm" aria-pressed={soundOn} onClick={onToggleSound}>
          {t(soundOn ? 'sound.on' : 'sound.off')}
        </Button>
        {home && (
          <Link href={home} className={buttonClass('secondary', 'sm')}>
            {t('leave')}
          </Link>
        )}
      </div>
      <ul className="flex gap-2 md:w-96">
        {turn.meters.map(({ label, value, goal, change }, index) => (
          <li key={label} className="min-w-0 flex-1 rounded-md bg-ink/80 px-3 py-2">
            <p className="line-clamp-2 font-display text-caption font-bold text-cream">{label}</p>
            <div className="mt-1 flex items-center gap-2">
              <div
                role="progressbar"
                aria-label={label}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={value}
                className="relative h-2.5 min-w-0 flex-1 overflow-hidden rounded-pill bg-cream/20"
              >
                <motion.div
                  initial={false}
                  animate={{ scaleX: value / 100 }}
                  transition={{ type: 'spring', stiffness: 160, damping: 22 }}
                  className={`size-full origin-left rounded-pill ${FILL[index] ?? FILL[0]}`}
                />
                <span className="absolute inset-y-0 w-0.5 bg-cream" style={{ left: `${goal}%` }} />
              </div>
              <span
                className={`shrink-0 font-display text-caption font-bold tabular-nums ${VALUE[index] ?? VALUE[0]}`}
              >
                {value}
                {change !== 0 && (
                  <motion.span
                    key={`${turn.state.nodeId}-${value}`}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className={change > 0 ? 'text-saved' : 'text-onair'}
                  >
                    {` ${change > 0 ? '+' : ''}${change}`}
                  </motion.span>
                )}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </header>
  )
}
