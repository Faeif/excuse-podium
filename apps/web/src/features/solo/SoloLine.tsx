import type { SoloBeat, SoloTurnResponse } from '@ep/contracts'
import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Pill, type PillTone } from '../../ui/Pill.tsx'
import { type LineLook, Script } from './Script.tsx'

const NAME_TONES: readonly PillTone[] = ['drama', 'logic', 'chaos', 'saved']

/** The line being said, under what the player said to bring it on. */
export function SoloLine({
  turn,
  beat: at,
  words,
  shown,
  look,
  isOpening,
}: {
  turn: SoloTurnResponse
  beat: number
  words: string
  /** The start of `words` that has come up so far. */
  shown: string
  look?: LineLook | undefined
  /** The place is being shown, so the words stand on the picture itself. */
  isOpening: boolean
}) {
  const beat = turn.beats[at] as SoloBeat
  const before = turn.beats[at - 1]
  const asked = before?.who === 'you' ? before.say : null
  const index = turn.cast.findIndex(({ id }) => id === beat.who)
  if (isOpening) {
    return (
      <p className="w-full max-w-4xl text-balance text-center font-display text-lead font-bold text-cream text-shadow-lg md:text-title">
        <Script text={words} shown={shown.length} />
      </p>
    )
  }
  if (index < 0) {
    return (
      <div className="flex w-full max-w-3xl flex-col gap-2 rounded-card bg-ink/80 p-4">
        {asked && <Asked text={asked} className="text-marquee" />}
        <p className="text-lead text-cream md:text-title">
          <Script text={words} shown={shown.length} look={look} />
        </p>
      </div>
    )
  }
  return (
    <Bubble>
      {asked && <Asked text={asked} className="text-ink/70" />}
      <Pill tone={NAME_TONES[index % NAME_TONES.length]}>{turn.cast[index]?.name}</Pill>
      <p className="font-display text-lead font-bold md:text-title">
        “<Script text={words} shown={shown.length} look={look} />
        <span className={shown.length < words.length ? 'opacity-0' : ''}>”</span>
      </p>
    </Bubble>
  )
}

function Asked({ text, className }: { text: string; className: string }) {
  const { t } = useTranslation('solo')
  return (
    <p className={`line-clamp-2 text-small ${className}`}>
      <strong className="font-display">{t('you')}</strong> {text}
    </p>
  )
}

function Bubble({ children }: { children: ReactNode }) {
  return (
    <motion.div
      initial={{ y: 16, scale: 0.96, opacity: 0 }}
      animate={{ y: 0, scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 420, damping: 26 }}
      className="flex w-full max-w-3xl flex-col items-start gap-2 rounded-card border-3 border-ink bg-cream p-4 text-ink shadow-stage"
    >
      {children}
    </motion.div>
  )
}
