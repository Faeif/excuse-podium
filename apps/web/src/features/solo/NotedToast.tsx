import type { SoloMemory, SoloTurnResponse } from '@ep/contracts'
import { motion } from 'motion/react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { useMoment } from '../../stage/effects/moments.ts'

/** Tells the player that what they just said will come back to them. */
export function NotedToast({ turn, noted }: { turn: SoloTurnResponse; noted: SoloMemory }) {
  const { t } = useTranslation('solo')
  const perform = useMoment()
  useEffect(() => perform('noted'), [perform])
  const name = turn.cast.find(({ id }) => id === noted.to)?.name ?? ''
  return (
    <motion.p
      role="status"
      data-noted
      initial={{ clipPath: 'inset(0 100% 0 0)', rotate: -2 }}
      animate={{ clipPath: 'inset(0 0% 0 0)', rotate: 0 }}
      transition={{ delay: 0.4, duration: 0.7 }}
      className="max-w-md rounded-md border-2 border-marquee/60 bg-ink/90 px-3 py-1.5 text-center text-small text-cream"
    >
      <strong className="font-display text-marquee">{t('memory.noted', { name })}</strong>{' '}
      {keepThaiWords(noted.fact)}
    </motion.p>
  )
}
