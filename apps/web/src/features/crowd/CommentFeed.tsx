import { motion, useReducedMotion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import type { RoomComment } from '../../lib/sse.ts'

const LIFE_SECONDS = 9

/** The room's chatter on the big screen. Old lines fade out, so the stage is never buried. */
export function CommentFeed({ comments }: { comments: readonly RoomComment[] }) {
  const { t } = useTranslation('host')
  const reducedMotion = useReducedMotion()
  return (
    <ul
      aria-label={t('comments.feed')}
      className="pointer-events-none fixed right-4 bottom-24 z-30 flex w-60 flex-col items-end gap-1.5 xl:w-80 2xl:w-96 max-lg:top-24 max-lg:bottom-auto"
    >
      {comments.map(({ seq, displayName, text }) => (
        <motion.li
          key={seq}
          layout={!reducedMotion}
          initial={{ opacity: 0, x: reducedMotion ? 0 : 48 }}
          animate={{ opacity: [0, 1, 1, 0], x: 0 }}
          transition={{
            opacity: { duration: LIFE_SECONDS, times: [0, 0.03, 0.85, 1] },
            x: { type: 'spring', stiffness: 420, damping: 26 },
          }}
          className="max-w-full rounded-card border-2 border-ink bg-cream px-3 py-1.5 text-ink shadow-float"
        >
          <span className="mr-1.5 font-display text-caption font-extrabold text-logic xl:text-label">
            {displayName}
          </span>
          <span className="break-words font-display text-label font-bold xl:text-body">{text}</span>
        </motion.li>
      ))}
    </ul>
  )
}
