import { motion, useReducedMotion } from 'motion/react'
import type { ReactNode } from 'react'

const TONE = {
  win: 'bg-marquee shadow-offset-onair',
  wait: 'bg-cream shadow-offset-marquee',
  drama: 'bg-cream shadow-offset-drama',
} as const

/** The one big thing a phone says between turns. */
export function PhonePoster({
  tone = 'wait',
  art,
  title,
  children,
}: {
  tone?: keyof typeof TONE
  art: ReactNode
  title: string
  children?: ReactNode
}) {
  const reducedMotion = useReducedMotion()
  return (
    <motion.div
      initial={reducedMotion ? false : { scale: 0.92, rotate: -2 }}
      animate={{ scale: 1, rotate: 0 }}
      transition={{ type: 'spring', stiffness: 240, damping: 18 }}
      className={`flex flex-col items-center gap-3 rounded-lg border-3 border-ink px-5 py-7 text-center text-ink ${TONE[tone]}`}
    >
      {art}
      <h1 className="max-w-full font-display text-display font-black text-balance break-words">
        {title}
      </h1>
      {children}
    </motion.div>
  )
}
