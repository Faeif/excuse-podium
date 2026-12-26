import { motion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import { FILL, lookOf, type ShownMeter, standingOf } from './meters.ts'

interface MeterBarProps {
  meter: ShownMeter
  /** Its place in the story, which decides its colour. */
  index: number
  /** Starts from where it stood before the last answer, so that one sees it move. */
  isMoving?: boolean
  /** On a phone or tablet the flag alone has to say how far it still is. */
  isBrief?: boolean
}

/** A meter with a flag where the player has to get it. */
export function MeterBar({ meter, index, isMoving = false, isBrief = false }: MeterBarProps) {
  const { t } = useTranslation('solo')
  const { label, value, goal, change } = meter
  const { key, left } = standingOf(meter)
  return (
    <>
      <div className="flex items-baseline gap-1.5">
        <span aria-hidden="true">{lookOf(meter)}</span>
        <span className="min-w-0 flex-1 truncate font-display text-caption font-bold text-cream">
          {label}
        </span>
        <span
          className={`shrink-0 font-display text-caption font-bold tabular-nums ${isBrief ? 'max-lg:hidden' : ''} ${key === 'reached' ? 'text-saved' : key === 'low' ? 'text-onair' : 'text-cream-dim'}`}
        >
          {t(`meter.${key}`, { left })}
        </span>
      </div>
      <div className="relative mt-1.5 mr-1">
        <div
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={value}
          className="h-2.5 overflow-hidden rounded-pill bg-cream/20"
        >
          <motion.div
            initial={isMoving ? { scaleX: (value - change) / 100 } : false}
            animate={{ scaleX: value / 100 }}
            transition={{ type: 'spring', stiffness: 90, damping: 14, delay: isMoving ? 0.45 : 0 }}
            className={`size-full origin-left rounded-pill ${key === 'reached' ? 'bg-saved' : (FILL[index] ?? FILL[0])}`}
          />
        </div>
        <span
          aria-hidden="true"
          className="absolute -top-1.5 bottom-0 w-0.5 bg-cream"
          style={{ left: `${goal}%` }}
        >
          <span
            className={`absolute top-0 left-0.5 h-2 w-2.5 [clip-path:polygon(0_0,100%_50%,0_100%)] ${key === 'reached' ? 'bg-saved' : 'bg-marquee'}`}
          />
        </span>
      </div>
    </>
  )
}
