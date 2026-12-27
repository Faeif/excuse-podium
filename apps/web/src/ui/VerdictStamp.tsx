import { motion } from 'motion/react'
import { SparkleBurst } from './ScorePaddle.tsx'

export type VerdictStampTone = 'saved' | 'onair' | 'chaos'

export interface VerdictStampProps {
  /** Stable ID enabling shared-element `layoutId` morph when transitioning layouts. */
  stampId?: string
  tone: VerdictStampTone
  headline: string
  subline: string
  /** Optional bonus/score caption displayed beneath the subline in expanded slam mode. */
  meta?: string
  /** When true, renders the dramatic full-screen slam with shockwave rings, speed rays, and grand sparkles. */
  expanded?: boolean
  /** When set in expanded mode, animates a subtle progress bar showing auto-advance timing. */
  autoAdvanceMs?: number
  reducedMotion?: boolean
  className?: string
}

const TONE_STYLE: Record<
  VerdictStampTone,
  { surface: string; ring: string; flash: string; shadow: string }
> = {
  saved: {
    surface: 'border-ink bg-saved text-ink',
    ring: 'border-saved',
    flash: 'bg-saved/25',
    shadow: 'shadow-offset-marquee',
  },
  onair: {
    surface: 'border-ink bg-onair text-cream',
    ring: 'border-onair',
    flash: 'bg-onair/25',
    shadow: 'shadow-offset-marquee',
  },
  chaos: {
    surface: 'border-ink bg-chaos text-ink',
    ring: 'border-chaos',
    flash: 'bg-chaos/25',
    shadow: 'shadow-offset-onair',
  },
}

const IMPACT_RAYS = [0, 45, 90, 135, 180, 225, 270, 315] as const

/**
 * Game-show verdict rubber stamp that supports an epic center-screen slam
 * (shockwaves, radial speed rays, screen flash, grand sparkle burst) and
 * morphs cleanly via `layoutId` into a docked corner stamp.
 */
export function VerdictStamp({
  stampId,
  tone,
  headline,
  subline,
  meta,
  expanded = false,
  autoAdvanceMs,
  reducedMotion = false,
  className = '',
}: VerdictStampProps) {
  const styles = TONE_STYLE[tone]

  const stampBody = (
    <motion.div
      layout={!reducedMotion && Boolean(stampId)}
      layoutId={!reducedMotion && stampId ? `verdict-stamp-${stampId}` : undefined}
      initial={
        reducedMotion
          ? false
          : expanded
            ? { scale: 3.2, rotate: -22, opacity: 0 }
            : { scale: 1.5, rotate: -14, opacity: 0 }
      }
      animate={
        reducedMotion
          ? { opacity: 1 }
          : expanded
            ? { scale: 1, rotate: -7, opacity: 1 }
            : { scale: 1, rotate: -5, opacity: 1 }
      }
      exit={reducedMotion ? { opacity: 0 } : { scale: 0.9, opacity: 0 }}
      transition={
        expanded
          ? { type: 'spring', stiffness: 520, damping: 20, mass: 0.9 }
          : { type: 'spring', stiffness: 360, damping: 24 }
      }
      className={`relative rounded-card text-center ${styles.surface} ${styles.shadow} ${
        expanded ? 'border-4 p-2.5' : 'border-3 p-1'
      } ${className}`}
    >
      {/* Concentric shockwave rings + comic speed rays on full-screen impact */}
      {expanded && !reducedMotion && (
        <>
          <motion.span
            aria-hidden="true"
            initial={{ scale: 0.5, opacity: 0.95 }}
            animate={{ scale: 2.6, opacity: 0 }}
            transition={{ duration: 0.65, ease: 'easeOut' }}
            className="pointer-events-none absolute inset-0 rounded-card border-4 border-marquee"
          />
          <motion.span
            aria-hidden="true"
            initial={{ scale: 0.4, opacity: 0.85 }}
            animate={{ scale: 3.3, opacity: 0 }}
            transition={{ duration: 0.82, delay: 0.06, ease: 'easeOut' }}
            className={`pointer-events-none absolute inset-0 rounded-card border-4 ${styles.ring}`}
          />
          <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-1/2">
            {IMPACT_RAYS.map((deg) => (
              <motion.span
                key={deg}
                style={{ rotate: deg }}
                initial={{ opacity: 0.95, scaleX: 0.4 }}
                animate={{ opacity: 0, scaleX: 2.2 }}
                transition={{ duration: 0.55, ease: 'easeOut' }}
                className="absolute -top-1 left-24 h-2 w-24 origin-left rounded-pill bg-marquee"
              />
            ))}
          </span>
        </>
      )}

      <SparkleBurst size={expanded ? 'lg' : 'sm'} reducedMotion={reducedMotion} />

      {/* Authentic inner dashed rubber-stamp frame */}
      <div
        className={`rounded-md border-dashed border-current/45 ${
          expanded ? 'border-4 px-10 py-5' : 'border-2 px-3.5 py-1'
        }`}
      >
        <p
          className={`font-display leading-none font-black tracking-tight ${
            expanded ? 'text-mega' : 'text-heading'
          }`}
        >
          {headline}
        </p>
        <p
          className={`font-display font-extrabold tracking-wide uppercase ${
            expanded ? 'mt-2 text-lead' : 'mt-0.5 text-micro'
          }`}
        >
          {subline}
        </p>
        {expanded && meta && (
          <p className="mt-2 inline-block rounded-pill border-2 border-ink bg-ink px-4 py-0.5 font-display text-lead font-black text-marquee tabular-nums">
            {meta}
          </p>
        )}
        {expanded && autoAdvanceMs && autoAdvanceMs > 0 && !reducedMotion && (
          <div
            aria-hidden="true"
            className="mx-auto mt-3 h-1.5 w-44 overflow-hidden rounded-pill bg-ink/25"
          >
            <motion.div
              initial={{ scaleX: 1 }}
              animate={{ scaleX: 0 }}
              transition={{ duration: autoAdvanceMs / 1000, ease: 'linear' }}
              className="h-full origin-left rounded-pill bg-ink"
            />
          </div>
        )}
      </div>
    </motion.div>
  )

  if (!expanded) return stampBody

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center bg-ink/45 pb-20"
    >
      {/* Brief full-screen impact flash */}
      {!reducedMotion && (
        <motion.div
          aria-hidden="true"
          initial={{ opacity: 0.8 }}
          animate={{ opacity: 0 }}
          transition={{ duration: 0.36, ease: 'easeOut' }}
          className={`pointer-events-none absolute inset-0 ${styles.flash}`}
        />
      )}
      {stampBody}
    </motion.div>
  )
}
