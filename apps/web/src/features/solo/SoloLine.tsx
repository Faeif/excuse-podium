import type { SoloBeat, SoloTurnResponse } from '@ep/contracts'
import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Pill, type PillTone } from '../../ui/Pill.tsx'
import { type LineLook, Script } from './Script.tsx'
import { Spoken } from './Spoken.tsx'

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
  if (turn.theme?.boxStyle === 'viral-shorts') {
    const visibleCaption = shown.replaceAll('*', '').trim()
    return (
      <motion.div
        initial={{ y: 12, scale: 0.96, opacity: 0 }}
        animate={{ y: 0, scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 460, damping: 24 }}
        className="flex w-full max-w-2xl flex-col items-center gap-1.5 px-2 text-center"
      >
        {asked && <Asked text={asked} className="text-cream/90" />}
        <Pill tone={NAME_TONES[index % NAME_TONES.length]}>{turn.cast[index]?.name}</Pill>
        <p
          className="text-balance text-center font-display text-title leading-snug font-black text-marquee md:text-heading"
          style={{
            WebkitTextStroke: '4px var(--color-ink)',
            paintOrder: 'stroke fill',
            textShadow: '0 4px 0 var(--color-ink), 0 8px 18px var(--color-ink)',
          }}
        >
          {visibleCaption
            ? `“${visibleCaption}${shown.length >= words.length ? '”' : ''}`
            : '\u00A0'}
        </p>
      </motion.div>
    )
  }
  return (
    <Bubble boxStyle={turn.theme?.boxStyle}>
      {asked && <Asked text={asked} className="text-ink/70" />}
      <Pill tone={NAME_TONES[index % NAME_TONES.length]}>{turn.cast[index]?.name}</Pill>
      <Spoken text={words} shown={shown.length} look={look} />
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

function Bubble({
  boxStyle,
  children,
}: {
  boxStyle?: NonNullable<SoloTurnResponse['theme']>['boxStyle'] | undefined
  children: ReactNode
}) {
  const surfaceClass =
    boxStyle === 'terminal'
      ? 'rounded-sm border-2 border-saved/70 bg-ink/95 font-mono text-saved shadow-stage'
      : boxStyle === 'retro-rpg'
        ? 'rounded-none border-4 border-cream bg-ink/95 text-cream shadow-stage'
        : boxStyle === 'cinema-sub'
          ? 'rounded-md border-0 bg-ink/80 text-cream backdrop-blur-sm'
          : boxStyle === 'vn-classic' || boxStyle === 'courtroom'
            ? 'rounded-card border-2 border-marquee/70 bg-ink/90 text-cream shadow-stage'
            : boxStyle === 'chat-phone'
              ? 'rounded-lg border-2 border-saved/40 bg-ink-soft/95 text-cream shadow-stage'
              : 'rounded-card border-3 border-ink bg-cream text-ink shadow-stage'
  return (
    <motion.div
      initial={{ y: 16, scale: 0.96, opacity: 0 }}
      animate={{ y: 0, scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 420, damping: 26 }}
      className={`flex w-full max-w-3xl flex-col items-start gap-2 p-4 ${surfaceClass}`}
    >
      {children}
    </motion.div>
  )
}
