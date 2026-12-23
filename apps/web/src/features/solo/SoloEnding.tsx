import type { SoloTurnResponse } from '@ep/contracts'
import { motion } from 'motion/react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { play } from '../../sfx/sfx.ts'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { Pill } from '../../ui/Pill.tsx'
import { readSoloSave, SOLO_ENDINGS } from './soloSave.ts'
import { storyPath } from './storyPath.ts'

type Ending = Extract<SoloTurnResponse['next'], { kind: 'ending' }>

const STAMP = {
  good: 'bg-saved text-ink shadow-offset-marquee',
  funny: 'bg-marquee text-ink shadow-offset-onair',
  bad: 'bg-onair text-cream shadow-offset-marquee',
  secret: 'bg-drama text-ink shadow-offset-marquee',
} as const

interface SoloEndingProps {
  storyId: string
  ending: Ending
  isNew: boolean
  onRestart: () => void
}

export function SoloEnding({ storyId, ending, isNew, onRestart }: SoloEndingProps) {
  const { t } = useTranslation('solo')
  useEffect(() => play(ending.tone === 'bad' ? 'boing' : 'sting'), [ending.tone])
  const found = readSoloSave(storyId).endings.length
  return (
    <section
      aria-labelledby="solo-ending"
      className="relative z-20 flex flex-col items-center gap-4 p-4 pb-6 text-center"
    >
      <motion.p
        initial={{ scale: 2.4, rotate: 8, opacity: 0 }}
        animate={{ scale: 1, rotate: -4, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 420, damping: 19 }}
        className={`-mt-10 rounded-card border-4 border-ink px-7 py-3 font-display text-display font-black italic md:text-mega ${STAMP[ending.tone]}`}
      >
        {t(`ending.${ending.tone}`)}
      </motion.p>
      <div className="flex w-full max-w-2xl flex-col gap-3 rounded-card border-3 border-ink bg-cream p-5 text-ink shadow-stage">
        <h2 id="solo-ending" className="font-display text-title font-black md:text-heading">
          {ending.title}
        </h2>
        <p className="text-lead">{ending.text}</p>
      </div>
      <p className="flex flex-wrap items-center justify-center gap-2">
        {isNew && <Pill tone="marquee">{t('newEnding')}</Pill>}
        <Pill>{t('found', { found, total: SOLO_ENDINGS })}</Pill>
      </p>
      <div className="flex w-full max-w-md flex-col gap-3 sm:flex-row sm:justify-center">
        <Button size="lg" onClick={onRestart}>
          {t('again')}
        </Button>
        <Link href={storyPath(storyId)} className={buttonClass('secondary', 'lg')}>
          {t('seeEndings')}
        </Link>
      </div>
    </section>
  )
}
