import type { SoloMemory, SoloTurnResponse } from '@ep/contracts'
import { motion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import { keepThaiWords } from '../../lib/thaiWrap.ts'

/** Tells the player that what they just said will come back to them. */
export function NotedToast({ turn, noted }: { turn: SoloTurnResponse; noted: SoloMemory }) {
  const { t } = useTranslation('solo')
  const name = turn.cast.find(({ id }) => id === noted.to)?.name ?? ''
  return (
    <motion.p
      role="status"
      data-noted
      initial={{ y: 16, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ delay: 0.5 }}
      className="max-w-md rounded-md border-2 border-marquee/60 bg-ink/90 px-3 py-1.5 text-center text-small text-cream"
    >
      <strong className="font-display text-marquee">{t('memory.noted', { name })}</strong>{' '}
      {keepThaiWords(noted.fact)}
    </motion.p>
  )
}
