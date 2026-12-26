import { motion, useReducedMotion } from 'motion/react'
import { Sticker } from '../../ui/Sticker.tsx'

type Piece = {
  id: string
  left: string
  top: string
  color: string
  shape: string
  rotate: number
  delay: number
  driftY: number
}

const WIDE_PIECES: readonly Piece[] = [
  {
    id: 'c1',
    left: '4%',
    top: '6%',
    color: 'bg-onair',
    shape: 'h-3 w-6 rounded-xs',
    rotate: -24,
    delay: 0,
    driftY: 12,
  },
  {
    id: 'c2',
    left: '40%',
    top: '5%',
    color: 'bg-logic',
    shape: 'size-3.5 rounded-pill',
    rotate: 12,
    delay: 0.4,
    driftY: 14,
  },
  {
    id: 'c3',
    left: '58%',
    top: '7%',
    color: 'bg-saved',
    shape: 'h-2.5 w-5 rounded-xs',
    rotate: 32,
    delay: 0.8,
    driftY: 12,
  },
  {
    id: 'c4',
    left: '74%',
    top: '14%',
    color: 'bg-drama',
    shape: 'size-3 rotate-45 rounded-xs',
    rotate: 15,
    delay: 0.2,
    driftY: 14,
  },
  {
    id: 'c5',
    left: '66%',
    top: '4%',
    color: 'bg-paper',
    shape: 'h-3 w-5 rounded-pill',
    rotate: -18,
    delay: 0.6,
    driftY: 12,
  },
  {
    id: 'c6',
    left: '86%',
    top: '18%',
    color: 'bg-onair',
    shape: 'size-3.5 rounded-xs',
    rotate: 40,
    delay: 1,
    driftY: 14,
  },
  {
    id: 'c7',
    left: '93%',
    top: '30%',
    color: 'bg-logic',
    shape: 'h-2.5 w-6 rounded-xs',
    rotate: -36,
    delay: 0.5,
    driftY: 12,
  },
  {
    id: 'c8',
    left: '4%',
    top: '42%',
    color: 'bg-saved',
    shape: 'size-3 rounded-pill',
    rotate: 22,
    delay: 0.3,
    driftY: 10,
  },
  {
    id: 'c9',
    left: '50%',
    top: '32%',
    color: 'bg-onair',
    shape: 'h-2.5 w-4 rounded-xs',
    rotate: -14,
    delay: 0.7,
    driftY: 12,
  },
  {
    id: 'c10',
    left: '48%',
    top: '90%',
    color: 'bg-drama',
    shape: 'h-3 w-5 rounded-xs',
    rotate: 28,
    delay: 0.9,
    driftY: 10,
  },
]

const COMPACT_PIECES: readonly Piece[] = [
  {
    id: 'p1',
    left: '6%',
    top: '30%',
    color: 'bg-onair',
    shape: 'h-2.5 w-5 rounded-xs',
    rotate: -24,
    delay: 0,
    driftY: 10,
  },
  {
    id: 'p2',
    left: '86%',
    top: '28%',
    color: 'bg-logic',
    shape: 'size-3 rounded-pill',
    rotate: 12,
    delay: 0.4,
    driftY: 12,
  },
  {
    id: 'p3',
    left: '12%',
    top: '48%',
    color: 'bg-saved',
    shape: 'size-3 rounded-pill',
    rotate: 22,
    delay: 0.3,
    driftY: 10,
  },
  {
    id: 'p4',
    left: '84%',
    top: '46%',
    color: 'bg-drama',
    shape: 'size-2.5 rotate-45 rounded-xs',
    rotate: 15,
    delay: 0.2,
    driftY: 12,
  },
  {
    id: 'p5',
    left: '8%',
    top: '62%',
    color: 'bg-paper',
    shape: 'h-2.5 w-4 rounded-pill',
    rotate: -18,
    delay: 0.6,
    driftY: 10,
  },
  {
    id: 'p6',
    left: '86%',
    top: '60%',
    color: 'bg-onair',
    shape: 'h-2.5 w-5 rounded-xs',
    rotate: 34,
    delay: 0.9,
    driftY: 10,
  },
]

/** Deterministic confetti ribbons and celebratory stickers for podium & ending cards. */
export function ChampionConfetti({ compact = false }: { compact?: boolean }) {
  const reducedMotion = Boolean(useReducedMotion())
  const pieces = compact ? COMPACT_PIECES : WIDE_PIECES

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
      {pieces.map((piece) => (
        <motion.span
          key={piece.id}
          style={{ left: piece.left, top: piece.top }}
          initial={reducedMotion ? { rotate: piece.rotate } : { scale: 0, rotate: piece.rotate }}
          animate={
            reducedMotion
              ? { rotate: piece.rotate }
              : {
                  scale: 1,
                  y: [0, -piece.driftY, 0],
                  rotate: [piece.rotate, piece.rotate + 16, piece.rotate],
                }
          }
          transition={{
            scale: { type: 'spring', stiffness: 260, damping: 16, delay: piece.delay * 0.25 },
            y: {
              duration: 3.2 + piece.delay,
              repeat: Number.POSITIVE_INFINITY,
              ease: 'easeInOut',
            },
            rotate: {
              duration: 4 + piece.delay,
              repeat: Number.POSITIVE_INFINITY,
              ease: 'easeInOut',
            },
          }}
          className={`absolute border-2 border-ink shadow-xs ${piece.color} ${piece.shape}`}
        />
      ))}

      <motion.div
        animate={reducedMotion ? undefined : { y: [0, -8, 0], rotate: [-8, 8, -8] }}
        transition={{ duration: 3.4, repeat: Number.POSITIVE_INFINITY, ease: 'easeInOut' }}
        className={`absolute ${compact ? 'right-4 top-24' : 'right-6 top-6'}`}
      >
        <Sticker id="sticker.sparkles" size={compact ? 'sm' : 'md'} />
      </motion.div>

      <motion.div
        animate={reducedMotion ? undefined : { scale: [1, 1.12, 1], rotate: [10, -6, 10] }}
        transition={{ duration: 2.8, repeat: Number.POSITIVE_INFINITY, ease: 'easeInOut' }}
        className={`absolute ${compact ? 'left-4 top-28' : 'right-56 top-16 hidden md:block'}`}
      >
        <Sticker id="sticker.star" size="sm" />
      </motion.div>

      {!compact && (
        <motion.div
          animate={reducedMotion ? undefined : { y: [0, -6, 0], rotate: [-12, 4, -12] }}
          transition={{ duration: 3.8, repeat: Number.POSITIVE_INFINITY, ease: 'easeInOut' }}
          className="absolute right-6 bottom-6 hidden sm:block"
        >
          <Sticker id="sticker.party" size="sm" />
        </motion.div>
      )}
    </div>
  )
}
