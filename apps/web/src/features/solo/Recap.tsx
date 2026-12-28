import type { SoloTurnResponse } from '@ep/contracts'
import { motion } from 'motion/react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { playSound } from '../../sfx/sfx.ts'
import { Button } from '../../ui/Button.tsx'
import { StageFrame } from '../../ui/index.ts'
import { InFrontOf, Teller } from './Teller.tsx'

interface RecapProps {
  recap: NonNullable<SoloTurnResponse['recap']>
  /** Where the new part begins. */
  backdrop?: string | undefined
  onBegin: () => void
}

/** What this player did in the part before, told before the curtain rises on the next one. */
export function Recap({ recap: { part, title, ending, said }, backdrop, onBegin }: RecapProps) {
  const { t } = useTranslation('solo')
  useEffect(() => {
    playSound({ id: 'rewind' })
  }, [])
  return (
    <StageFrame>
      <section
        aria-labelledby="recap"
        className="mx-auto flex min-h-[72dvh] w-full max-w-2xl flex-col items-center justify-center gap-6 py-6 text-center"
      >
        <header>
          <p className="font-display text-label font-bold text-cream-dim">{t('recap.before')}</p>
          <h1 id="recap" className="font-display text-title font-black text-cream">
            {keepThaiWords(title)}
          </h1>
        </header>
        <InFrontOf {...(backdrop && { backdrop })}>
          <Teller>
            {t('recap.ended')} <strong>{keepThaiWords(ending)}</strong>
          </Teller>
          {said && (
            <motion.blockquote
              initial={{ x: 60, rotate: 4, opacity: 0 }}
              animate={{ x: 0, rotate: 1.5, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 220, damping: 18, delay: 0.7 }}
              className="self-end rounded-card border-3 border-ink bg-marquee px-5 py-3 text-left font-display text-lead font-bold text-ink shadow-offset-onair"
            >
              <span className="block text-caption">{t('recap.said')}</span>“{keepThaiWords(said)}”
            </motion.blockquote>
          )}
        </InFrontOf>
        <Button size="lg" onClick={onBegin}>
          {t('recap.begin', { part })}
        </Button>
      </section>
    </StageFrame>
  )
}
