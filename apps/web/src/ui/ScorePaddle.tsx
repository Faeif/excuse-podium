import { motion } from 'motion/react'
import { useEffect, useState } from 'react'

export const SPARKLE_PARTICLES = [
  { id: 'sp-1', x: -64, y: -44, tone: 'bg-marquee' },
  { id: 'sp-2', x: 66, y: -40, tone: 'bg-saved' },
  { id: 'sp-3', x: -74, y: 16, tone: 'bg-drama' },
  { id: 'sp-4', x: 74, y: 18, tone: 'bg-chaos' },
  { id: 'sp-5', x: 0, y: -62, tone: 'bg-cream' },
  { id: 'sp-6', x: -36, y: 48, tone: 'bg-marquee' },
  { id: 'sp-7', x: 38, y: 48, tone: 'bg-saved' },
] as const

const GRAND_SPARKLE_PARTICLES = [
  { id: 'gs-1', x: -170, y: -115, tone: 'bg-marquee' },
  { id: 'gs-2', x: 175, y: -110, tone: 'bg-saved' },
  { id: 'gs-3', x: -205, y: 18, tone: 'bg-cream' },
  { id: 'gs-4', x: 205, y: 24, tone: 'bg-chaos' },
  { id: 'gs-5', x: 0, y: -150, tone: 'bg-marquee' },
  { id: 'gs-6', x: -135, y: 120, tone: 'bg-saved' },
  { id: 'gs-7', x: 140, y: 118, tone: 'bg-drama' },
  { id: 'gs-8', x: -85, y: -135, tone: 'bg-cream' },
  { id: 'gs-9', x: 92, y: -130, tone: 'bg-chaos' },
  { id: 'gs-10', x: -190, y: -48, tone: 'bg-drama' },
  { id: 'gs-11', x: 188, y: -44, tone: 'bg-marquee' },
  { id: 'gs-12', x: 0, y: 135, tone: 'bg-cream' },
] as const

export interface SparkleBurstProps {
  /** Dot size & spread token: `sm` for compact stamps, `md` for score pop-ups, `lg` for grand verdict slam. */
  size?: 'sm' | 'md' | 'lg'
  reducedMotion?: boolean
}

/** Radial particle burst anchored at the center of its parent container. */
export function SparkleBurst({ size = 'md', reducedMotion = false }: SparkleBurstProps) {
  if (reducedMotion) return null
  const particles = size === 'lg' ? GRAND_SPARKLE_PARTICLES : SPARKLE_PARTICLES
  const dotSize = size === 'sm' ? 'size-2.5' : size === 'lg' ? 'size-4' : 'size-3'
  const duration = size === 'sm' ? 0.65 : size === 'lg' ? 0.9 : 0.7
  return (
    <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-1/2">
      {particles.map((sp) => (
        <motion.span
          key={sp.id}
          initial={{
            opacity: 1,
            scale: size === 'lg' ? 1.8 : size === 'sm' ? 1.2 : 1.4,
            x: 0,
            y: 0,
          }}
          animate={{ opacity: 0, scale: 0.15, x: sp.x, y: sp.y }}
          transition={{ duration, ease: 'easeOut' }}
          className={`absolute ${dotSize} rounded-pill ${sp.tone}`}
        />
      ))}
    </span>
  )
}

/** Smoothly rolls a displayed number from 0 up to target whenever `triggerKey` changes. */
export function useCountUp(
  target: number,
  durationMs: number,
  triggerKey: string,
  disabled = false,
): number {
  const [value, setValue] = useState(disabled ? target : 0)
  useEffect(() => {
    if (!triggerKey || disabled) {
      setValue(target)
      return
    }
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs)
      const eased = 1 - (1 - t) ** 3
      setValue(target * eased)
      if (t < 1) raf = window.requestAnimationFrame(tick)
    }
    setValue(0)
    raf = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(raf)
  }, [target, durationMs, triggerKey, disabled])
  return value
}

export type ScorePaddleTilt = 'left' | 'center' | 'right'

export interface ScorePaddleProps {
  /** Stable ID used for shared-element `layoutId` morph between pop-up and dock. */
  paddleId: string
  /** Small uppercase label above the score (e.g. judge name when docked or "Judge score" when expanded). */
  label: string
  /** Optional header badge shown in expanded pop-up mode (e.g. speaker name). */
  badge?: string
  /** Optional Tailwind classes styling the expanded header badge pill. */
  badgeClass?: string
  score: number
  maxScore?: number
  /** Decimal digits to display; defaults to 0 for integer pools (>= 20) and 1 for 0..10 ratings. */
  decimals?: number
  scoreDelta?: number
  expanded?: boolean
  tilt?: ScorePaddleTilt
  reducedMotion?: boolean
  className?: string
}

const TILT_DEG: Record<ScorePaddleTilt, number> = {
  left: -3,
  center: -1,
  right: 3,
}

/**
 * Reusable Olympic/game-show score paddle that supports a dramatic center-stage pop-up
 * and smoothly shrinks via `layoutId` into a compact docked badge.
 */
export function ScorePaddle({
  paddleId,
  label,
  badge,
  badgeClass = 'bg-marquee text-ink',
  score,
  maxScore = 10,
  decimals,
  scoreDelta = 0,
  expanded = false,
  tilt = 'left',
  reducedMotion = false,
  className = '',
}: ScorePaddleProps) {
  const shown = useCountUp(score, 480, `${paddleId}:${score}`, reducedMotion || !expanded)
  const precision = decimals ?? (maxScore >= 20 ? 0 : 1)
  const formattedScore = precision === 0 ? String(Math.round(shown)) : shown.toFixed(precision)
  const ratio = maxScore > 0 ? score / maxScore : 0
  const isHigh = ratio >= 0.8
  const isLow = ratio < 0.5
  const deltaText = scoreDelta > 0 ? `+${scoreDelta}` : String(scoreDelta)
  const paddleClass = isHigh
    ? 'border-ink bg-marquee text-ink shadow-offset-saved'
    : isLow
      ? 'border-ink bg-onair text-cream shadow-offset-marquee'
      : 'border-ink bg-cream text-ink shadow-offset-marquee'
  const restRotate = expanded ? -2 : TILT_DEG[tilt]

  return (
    <motion.div
      layout={!reducedMotion}
      layoutId={reducedMotion ? undefined : `score-paddle-${paddleId}`}
      initial={reducedMotion ? false : { scale: 0.45, rotate: isLow ? -16 : -10, opacity: 0 }}
      animate={
        reducedMotion
          ? { opacity: 1 }
          : expanded && isLow
            ? { scale: 1, rotate: [-8, 7, -5, 4, -2], opacity: 1 }
            : { scale: 1, rotate: restRotate, opacity: 1 }
      }
      exit={reducedMotion ? { opacity: 0 } : { scale: 0.85, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 360, damping: 24 }}
      className={`relative flex shrink-0 flex-col items-center rounded-card text-center ${paddleClass} ${
        expanded ? 'min-w-64 gap-2 border-4 px-8 py-6' : 'min-w-36 gap-0.5 border-3 px-3 py-1.5'
      } ${className}`}
    >
      {expanded && !isLow && <SparkleBurst size="md" reducedMotion={reducedMotion} />}

      {expanded && badge && (
        <span
          className={`rounded-pill border-2 border-ink px-4 py-0.5 font-display text-lead font-black ${badgeClass}`}
        >
          {badge}
        </span>
      )}

      <span
        className={`font-display font-extrabold tracking-wide uppercase ${
          expanded ? 'text-label' : 'text-micro leading-tight'
        } ${isLow ? 'text-cream/90' : 'text-ink/75'}`}
      >
        {label}
      </span>

      <div className="flex items-baseline gap-1.5 leading-none">
        <span
          className={`font-display font-black tabular-nums ${
            expanded ? 'text-mega' : 'text-heading'
          }`}
        >
          {formattedScore}
        </span>
        <span
          className={`font-display font-extrabold ${
            expanded ? 'text-heading' : 'text-micro'
          } ${isLow ? 'text-cream/80' : 'text-ink/70'}`}
        >
          / {maxScore}
        </span>
        {!expanded && scoreDelta !== 0 && (
          <span
            className={`ml-0.5 rounded-pill px-1.5 py-0.5 font-display text-micro leading-none font-black tabular-nums ${
              scoreDelta > 0 ? 'bg-saved text-ink' : 'bg-ink text-onair'
            }`}
          >
            {deltaText}
          </span>
        )}
      </div>

      <div className={`flex w-full items-center gap-2 ${expanded ? 'mt-1' : 'mt-0.5'}`}>
        <div
          aria-hidden="true"
          className={`flex-1 overflow-hidden rounded-pill ${expanded ? 'h-3' : 'h-1.5'} ${
            isLow ? 'bg-ink/35' : 'bg-ink/15'
          }`}
        >
          <div
            style={{ width: `${Math.min(100, Math.max(0, ratio * 100))}%` }}
            className={`h-full rounded-pill transition-[width] duration-normal ${
              isHigh ? 'bg-saved' : isLow ? 'bg-cream' : 'bg-logic'
            }`}
          />
        </div>
        {expanded && scoreDelta !== 0 && (
          <span
            className={`rounded-pill px-2.5 py-1 font-display text-label leading-none font-black tabular-nums ${
              scoreDelta > 0 ? 'bg-saved text-ink' : 'bg-ink text-onair'
            }`}
          >
            {deltaText}
          </span>
        )}
      </div>
    </motion.div>
  )
}
