import { motion } from 'motion/react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import type { Cue } from '../../sfx/sfx.ts'
import { useMoment } from '../../stage/effects/moments.ts'
import { MeterBar } from './MeterBar.tsx'
import { justReached, type ShownMeter } from './meters.ts'

const cueFor = (moved: readonly ShownMeter[]): Cue => {
  if (moved.some(justReached)) return 'sting'
  return moved.some(({ change }) => change > 0) ? 'sparkle' : 'boing'
}

/** What the last answer did, big and in the middle, before the story goes on. */
export function MeterMoment({
  meters,
  onCue,
}: {
  meters: readonly ShownMeter[]
  onCue: (cue: Cue) => void
}) {
  const { t } = useTranslation('solo')
  const perform = useMoment()
  const moved = meters.filter(({ change }) => change !== 0)
  // biome-ignore lint/correctness/useExhaustiveDependencies: one sound for one answer
  useEffect(() => {
    if (moved.length > 0) onCue(cueFor(moved))
    if (moved.some(justReached)) perform('reached')
  }, [meters])
  if (moved.length === 0) return null
  return (
    <ul role="status" data-meter-moment className="flex w-72 max-w-full flex-col gap-1.5 md:w-96">
      {moved.map((meter, row) => (
        <motion.li
          key={meter.label}
          initial={{ x: -24, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 380, damping: 24, delay: 0.15 + row * 0.12 }}
          className={`flex items-center gap-3 rounded-md border-2 bg-ink/90 px-3 py-2 ${meter.change > 0 ? 'border-saved' : 'border-onair'}`}
        >
          <motion.strong
            initial={{ scale: 2.2 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 420, damping: 15, delay: 0.3 + row * 0.12 }}
            className={`shrink-0 font-display text-title font-black tabular-nums ${meter.change > 0 ? 'text-saved' : 'text-onair'}`}
          >
            {`${meter.change > 0 ? '+' : '−'}${Math.abs(meter.change)}`}
          </motion.strong>
          <div className="min-w-0 flex-1">
            <MeterBar meter={meter} index={meters.indexOf(meter)} isMoving />
            {justReached(meter) && (
              <p className="mt-1 font-display text-caption font-bold text-saved">
                {t('meter.justReached')}
              </p>
            )}
          </div>
        </motion.li>
      ))}
    </ul>
  )
}
