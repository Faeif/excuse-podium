import type { SoloTurnResponse } from '@ep/contracts'
import { motion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { play } from '../../sfx/sfx.ts'
import { SayBox } from './SayBox.tsx'
import type { PlayedStory } from './soloApi.ts'

type Answer = Extract<SoloTurnResponse['next'], { kind: 'answer' }>
type Talk = NonNullable<NonNullable<Answer['say']>['talk']>

const TONE = {
  sweet: { edge: 'border-t-drama', text: 'text-drama' },
  playful: { edge: 'border-t-chaos', text: 'text-chaos' },
  risky: { edge: 'border-t-onair', text: 'text-onair' },
  bold: { edge: 'border-t-saved', text: 'text-saved' },
} as const

interface SoloAnswerProps {
  story: PlayedStory
  answer: Answer
  sending: boolean
  handsFree: boolean
  onListening: (listening: boolean) => void
  onPick: (option: number) => void
  onSay: (text: string, spoken: boolean) => void
}

/** Talk your way out of it, or tap one of the written answers. */
export function SoloAnswer({ answer, sending, onPick, ...talking }: SoloAnswerProps) {
  const { t } = useTranslation('solo')
  const { say, prompt, options } = answer
  return (
    <section
      aria-label={prompt}
      className="relative z-20 flex w-full max-w-5xl flex-col gap-2 rounded-card bg-ink/85 p-3"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="font-display text-label font-bold text-marquee">
          {sending && say ? t('thinking', { name: say.to }) : prompt}
        </p>
        {say?.talk && <Needle talk={say.talk} name={say.to} />}
      </div>
      <ul className="grid auto-cols-fr gap-2 md:grid-flow-col">
        {options.map(({ index, label, tone }) => (
          <motion.li
            key={label}
            initial={{ y: 12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 380, damping: 26, delay: index * 0.05 }}
          >
            <button
              type="button"
              disabled={sending}
              onClick={() => {
                play('tap')
                onPick(index)
              }}
              className={`flex size-full min-h-11 cursor-pointer items-baseline gap-2 rounded-md border-2 border-t-4 border-cream/20 bg-ink-soft px-3 py-1.5 text-left text-label text-cream transition-[translate,border-color] duration-fast hover:-translate-y-0.5 hover:border-cream focus-visible:outline-3 focus-visible:outline-cream active:translate-y-0.5 disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none md:flex-col md:gap-0.5 ${tone ? TONE[tone].edge : ''}`}
            >
              {tone && (
                <span className={`shrink-0 font-display text-caption font-bold ${TONE[tone].text}`}>
                  {t(`tone.${tone}`)}
                </span>
              )}
              {keepThaiWords(label)}
            </button>
          </motion.li>
        ))}
      </ul>
      {say && <SayBox say={say} sending={sending} {...talking} />}
    </section>
  )
}

/** Which way the character is leaning, and how many more lines the player gets. */
function Needle({ talk: { sway, goal, left }, name }: { talk: Talk; name: string }) {
  const { t } = useTranslation('solo')
  return (
    <div className="flex shrink-0 items-center gap-2">
      <div
        role="progressbar"
        aria-label={t('talk.leaning', { name })}
        aria-valuemin={-goal}
        aria-valuemax={goal}
        aria-valuenow={sway}
        className="relative h-3 w-24 rounded-pill bg-gradient-to-r from-onair via-ink-soft to-saved md:w-40"
      >
        <motion.span
          initial={false}
          animate={{ left: `${((sway + goal) / (2 * goal)) * 100}%` }}
          transition={{ type: 'spring', stiffness: 220, damping: 12 }}
          className="absolute -inset-y-1 w-1.5 -translate-x-1/2 rounded-pill bg-cream"
        />
      </div>
      <span className="font-display text-caption font-bold text-cream">
        {t(left === 1 ? 'talk.last' : 'talk.left', { left })}
      </span>
    </div>
  )
}
