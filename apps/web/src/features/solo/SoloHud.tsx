import type { SoloTurnResponse } from '@ep/contracts'
import { motion } from 'motion/react'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { Pill } from '../../ui/Pill.tsx'
import { MeterBar } from './MeterBar.tsx'
import { PlaySettings } from './PlaySettings.tsx'
import { AppIcon } from './phone/AppIcon.tsx'

/** What the player has with them. */
export type Carried = 'bag' | 'map' | 'phone'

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
      <span
        key={`picture-${count}`}
        className={`block size-full ${count > 0 ? 'motion-safe:animate-peek' : ''}`}
      >
        {picture}
      </span>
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
  extra,
  belowMeters,
}: {
  /** Where leaving goes, if this is the place to leave from. */
  home?: string | undefined
  turn: SoloTurnResponse
  soundOn: boolean
  onToggleSound: () => void
  carries?: { bag: number; hasMap: boolean; news: number }
  onTakeOut?: (what: Carried) => void
  extra?: ReactNode
  belowMeters?: ReactNode
}) {
  const { t } = useTranslation('solo')
  const { now, total } = turn.act
  const [isTuning, setTuning] = useState(false)
  return (
    <header
      style={{ paddingTop: 'calc(0.75rem + var(--ep-safe-top, 0px))' }}
      className="relative z-20 flex flex-col gap-2 px-3 pb-3 md:flex-row md:items-start md:justify-between md:px-5 md:pb-5"
    >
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
              count={carries?.news}
              picture={<AppIcon id="chats" />}
              onClick={() => onTakeOut('phone')}
            />
          </>
        )}
        {extra}
        <Button variant="secondary" size="sm" onClick={() => setTuning(true)}>
          {t(soundOn ? 'tune.open' : 'tune.muted')}
        </Button>
        <PlaySettings
          isOpen={isTuning}
          onClose={() => setTuning(false)}
          soundOn={soundOn}
          onToggleSound={onToggleSound}
        />
        {home && (
          <Link href={home} className={buttonClass('secondary', 'sm')}>
            {t('leave')}
          </Link>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-2 md:w-96">
        {turn.meters.length > 0 && (
          <ul className="flex min-w-0 gap-2">
            {turn.meters.map((meter, index) => (
              <li key={meter.label} className="min-w-0 flex-1 rounded-md bg-ink/80 px-3 py-2">
                <MeterBar meter={meter} index={index} isBrief />
              </li>
            ))}
          </ul>
        )}
        {belowMeters}
      </div>
    </header>
  )
}
