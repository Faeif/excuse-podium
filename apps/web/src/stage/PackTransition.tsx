import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect } from 'react'

export type PackTransitionStyle =
  'gavel-slam' | 'spotlight-iris' | 'curtain-sweep' | 'slide-sweep' | 'sakura-wipe'

export interface PackTransitionConfig {
  style: PackTransitionStyle
  durationMs: number
  reducedDurationMs: number
  accentClass: string
  badgeText: string
}

export const MAX_PACK_TRANSITION_MS = 1200
export const REDUCED_TRANSITION_MS = 150

const STAGE_TRANSITIONS: Record<string, PackTransitionConfig> = {
  'classroom-r301': {
    style: 'gavel-slam',
    durationMs: 900,
    reducedDurationMs: REDUCED_TRANSITION_MS,
    accentClass: 'bg-logic text-cream',
    badgeText: 'เข้าห้องสอบสวน!',
  },
  'dorm-night': {
    style: 'spotlight-iris',
    durationMs: 950,
    reducedDurationMs: REDUCED_TRANSITION_MS,
    accentClass: 'bg-chaos text-ink',
    badgeText: 'ไฟฉายส่อง!',
  },
  'fantasy-throne': {
    style: 'curtain-sweep',
    durationMs: 1100,
    reducedDurationMs: REDUCED_TRANSITION_MS,
    accentClass: 'bg-marquee text-ink',
    badgeText: 'เปิดท้องพระโรง!',
  },
  'office-meeting': {
    style: 'slide-sweep',
    durationMs: 850,
    reducedDurationMs: REDUCED_TRANSITION_MS,
    accentClass: 'bg-saved text-ink',
    badgeText: 'เริ่มประชุมด่วน!',
  },
  'rooftop-mookata': {
    style: 'sakura-wipe',
    durationMs: 1000,
    reducedDurationMs: REDUCED_TRANSITION_MS,
    accentClass: 'bg-drama text-ink',
    badgeText: 'เปลี่ยนฉากดาดฟ้า!',
  },
}

const DEFAULT_TRANSITION: PackTransitionConfig = {
  style: 'spotlight-iris',
  durationMs: 900,
  reducedDurationMs: REDUCED_TRANSITION_MS,
  accentClass: 'bg-marquee text-ink',
  badgeText: 'เปลี่ยนฉาก!',
}

export function resolvePackTransition(
  stageId: string,
  customStyle?: PackTransitionStyle,
): PackTransitionConfig {
  const base = STAGE_TRANSITIONS[stageId] ?? DEFAULT_TRANSITION
  const style = customStyle ?? base.style
  return {
    ...base,
    style,
    durationMs: Math.min(MAX_PACK_TRANSITION_MS, Math.max(200, base.durationMs)),
    reducedDurationMs: Math.min(REDUCED_TRANSITION_MS, base.reducedDurationMs),
  }
}

export function getEffectiveTransitionDurationMs(
  config: PackTransitionConfig,
  reducedMotion: boolean,
): number {
  return reducedMotion
    ? config.reducedDurationMs
    : Math.min(MAX_PACK_TRANSITION_MS, config.durationMs)
}

export interface PackTransitionProps {
  visible: boolean
  stageId: string
  title: string
  subtitle?: string
  customStyle?: PackTransitionStyle
  onComplete?: () => void
}

export function PackTransition({
  visible,
  stageId,
  title,
  subtitle,
  customStyle,
  onComplete,
}: PackTransitionProps) {
  const reducedMotion = Boolean(useReducedMotion())
  const config = resolvePackTransition(stageId, customStyle)
  const durationMs = getEffectiveTransitionDurationMs(config, reducedMotion)

  useEffect(() => {
    if (!visible || !onComplete) return
    const timer = setTimeout(onComplete, durationMs)
    return () => clearTimeout(timer)
  }, [visible, durationMs, onComplete])

  const initialVariant = reducedMotion
    ? { opacity: 0 }
    : config.style === 'gavel-slam'
      ? { opacity: 0, scale: 1.2 }
      : config.style === 'slide-sweep' || config.style === 'sakura-wipe'
        ? { opacity: 0, x: '-100%' }
        : config.style === 'curtain-sweep'
          ? { opacity: 0, y: '-100%' }
          : { opacity: 0, scale: 0.85 }

  const exitVariant = reducedMotion
    ? { opacity: 0 }
    : config.style === 'slide-sweep' || config.style === 'sakura-wipe'
      ? { opacity: 0, x: '100%' }
      : { opacity: 0, scale: 1.04 }

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="status"
          aria-live="polite"
          data-transition-style={config.style}
          data-reduced-motion={reducedMotion ? 'true' : 'false'}
          initial={initialVariant}
          animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
          exit={exitVariant}
          transition={{ duration: Math.min(0.45, durationMs / 1000 / 2) }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-ink/95 p-6 text-center text-cream"
        >
          <span
            className={`rounded-pill border-3 border-ink px-4 py-1 font-display text-caption font-extrabold shadow-offset-onair ${config.accentClass}`}
          >
            {config.badgeText}
          </span>
          <h2 className="mt-4 font-display text-display font-black tracking-tight text-marquee">
            {title}
          </h2>
          {subtitle && <p className="mt-2 font-display text-lead text-cream-dim">{subtitle}</p>}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
