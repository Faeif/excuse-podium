import { AnimatePresence, motion } from 'motion/react'
import { useEffect } from 'react'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { useMoment } from '../../stage/effects/moments.ts'

const HEARTBEAT_MS = 2600

const LANDS = {
  believed: { y: -150, scale: 0.2, rotate: 0, opacity: 0 },
  doubted: { y: 130, scale: 0.9, rotate: 24, opacity: 0 },
  heard: { y: -60, scale: 0.7, rotate: 0, opacity: 0 },
} as const
export type Landing = keyof typeof LANDS

const FLIGHT = {
  start: { y: 120, scale: 0.5, rotate: -8, opacity: 0 },
  up: { y: 0, scale: 1, rotate: -2, opacity: 1 },
  land: (how: Landing) => ({
    ...LANDS[how],
    transition: { duration: 0.55, ease: 'easeIn' as const },
  }),
}

/** What the player just said hangs in the air until somebody makes up their mind about it. */
export function FlyingWords({ text, landing }: { text: string | undefined; landing: Landing }) {
  return (
    <AnimatePresence custom={landing}>
      {text && (
        <motion.div
          key="words"
          data-flying
          aria-hidden="true"
          variants={FLIGHT}
          initial="start"
          animate="up"
          exit="land"
          transition={{ type: 'spring', stiffness: 260, damping: 17 }}
          className="max-w-xs rounded-bubble border-3 border-ink bg-logic px-4 py-2 text-center font-display text-label font-bold text-cream md:max-w-md md:text-lead"
        >
          <p className="line-clamp-2 motion-safe:animate-hover">{keepThaiWords(`“${text}”`)}</p>
          <Heartbeat />
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** The room holds its breath for as long as it takes. */
function Heartbeat() {
  const perform = useMoment()
  useEffect(() => {
    const timer = setInterval(() => perform('waiting'), HEARTBEAT_MS)
    return () => clearInterval(timer)
  }, [perform])
  return null
}
