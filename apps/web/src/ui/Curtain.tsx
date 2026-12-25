import { motion } from 'motion/react'
import { useEffect, useState } from 'react'

/** Quicker than this, nobody has seen a curtain, so none has to open. */
const UNSEEN_MS = 300
const FOLDS = [0, 1, 2, 3, 4, 5]

/** Stays shut in front of a story that is being fetched, and opens on it. */
export function Curtain({ label, isOpen }: { label: string; isOpen: boolean }) {
  const [shutAt] = useState(() => performance.now())
  const [phase, setPhase] = useState<'shut' | 'opening' | 'gone'>(isOpen ? 'gone' : 'shut')
  useEffect(() => {
    if (isOpen)
      setPhase((now) =>
        now === 'gone' || performance.now() - shutAt < UNSEEN_MS ? 'gone' : 'opening',
      )
  }, [isOpen, shutAt])
  if (phase === 'gone') return null
  const isOpening = phase === 'opening'
  return (
    <div
      role={isOpening ? undefined : 'status'}
      data-curtain={phase}
      className={`fixed inset-0 z-50 flex animate-bone-still ${isOpening ? 'pointer-events-none' : ''}`}
    >
      {(['-100%', '100%'] as const).map((away) => (
        <motion.div
          key={away}
          aria-hidden="true"
          animate={{ x: isOpening ? away : 0 }}
          transition={{ duration: 0.7, ease: [0.7, 0, 0.3, 1] }}
          onAnimationComplete={() => isOpening && setPhase('gone')}
          className="flex h-full w-1/2 bg-onair shadow-float"
        >
          {FOLDS.map((fold) => (
            <span key={fold} className="flex-1 bg-gradient-to-r from-ink/70 to-ink/10" />
          ))}
        </motion.div>
      ))}
      {!isOpening && (
        <p className="absolute inset-0 flex items-center justify-center p-6 text-center font-display text-title font-black text-cream italic">
          <span className="rounded-md border-3 border-ink bg-ink/80 px-5 py-3">{label}</span>
        </p>
      )}
    </div>
  )
}
