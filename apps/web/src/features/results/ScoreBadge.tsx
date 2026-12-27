import { SCORE_MAX_TOTAL } from '@ep/contracts'
import { animate, useReducedMotion } from 'motion/react'
import { type ReactNode, useEffect, useState } from 'react'
import { Sticker } from '../../ui/Sticker.tsx'

/** Tilted comic trophy scoreboard with smooth count-up total score. */
export function ScoreBadge({
  score,
  label,
  detail,
  compact = false,
}: {
  score: number
  label: string
  detail?: ReactNode
  compact?: boolean
}) {
  const reducedMotion = Boolean(useReducedMotion())
  const [displayScore, setDisplayScore] = useState(reducedMotion ? score : 0)

  useEffect(() => {
    if (reducedMotion) {
      setDisplayScore(score)
      return
    }
    const controls = animate(0, score, {
      duration: 0.9,
      ease: 'easeOut',
      onUpdate: (latest) => setDisplayScore(Math.round(latest)),
    })
    return () => controls.stop()
  }, [reducedMotion, score])

  if (compact) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-card border-3 border-ink bg-ink px-4 py-2 text-marquee shadow-offset-onair -rotate-1">
        <span className="flex items-center gap-2 font-display text-label font-extrabold text-cream">
          <Sticker id="sticker.trophy" size="sm" />
          {label}
        </span>
        <span className="font-display text-title leading-none font-black tabular-nums text-marquee">
          {displayScore}
        </span>
      </div>
    )
  }

  return (
    <div className="inline-flex flex-col gap-1.5 self-start rounded-card border-4 border-ink bg-ink px-5 py-3 text-marquee shadow-offset-onair -rotate-1">
      <div className="flex items-center gap-3">
        <Sticker id="sticker.trophy" size="md" />
        <div className="flex flex-col">
          <span className="font-display text-caption font-extrabold tracking-wide text-cream uppercase">
            {label}
          </span>
          <span className="flex items-baseline gap-1.5 font-display text-mega leading-none font-black tabular-nums text-marquee">
            <span>{displayScore}</span>
            <span className="text-heading font-extrabold text-cream/70">/ {SCORE_MAX_TOTAL}</span>
          </span>
        </div>
      </div>
      {detail && <div className="font-body text-small font-semibold text-cream">{detail}</div>}
    </div>
  )
}
