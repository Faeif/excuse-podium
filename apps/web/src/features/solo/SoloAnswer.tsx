import type { AnswerTone, HeldItem, SoloTurnResponse } from '@ep/contracts'
import { motion } from 'motion/react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { play } from '../../sfx/sfx.ts'
import { useMoment } from '../../stage/effects/moments.ts'
import { Button } from '../../ui/Button.tsx'
import { Deals } from './Deals.tsx'
import { Earshot, type Whispering } from './Earshot.tsx'
import { EvidenceRow } from './EvidenceRow.tsx'
import { lookOf, type ShownMeter } from './meters.ts'
import { SayBox } from './SayBox.tsx'
import { SuspenseLine } from './Suspense.tsx'
import type { PlayedStory } from './soloApi.ts'

type Answer = Extract<SoloTurnResponse['next'], { kind: 'answer' }>
type Talk = NonNullable<NonNullable<Answer['say']>['talk']>

const TONE: Record<AnswerTone, { edge: string; text: string }> = {
  sweet: { edge: 'border-t-drama', text: 'text-drama' },
  playful: { edge: 'border-t-chaos', text: 'text-chaos' },
  risky: { edge: 'border-t-onair', text: 'text-onair' },
  bold: { edge: 'border-t-saved', text: 'text-saved' },
  honest: { edge: 'border-t-saved', text: 'text-saved' },
  kind: { edge: 'border-t-drama', text: 'text-drama' },
  dodge: { edge: 'border-t-logic', text: 'text-logic' },
  blame: { edge: 'border-t-onair', text: 'text-onair' },
  bluff: { edge: 'border-t-marquee', text: 'text-marquee' },
  sneaky: { edge: 'border-t-logic', text: 'text-logic' },
  silent: { edge: 'border-t-cream', text: 'text-cream-dim' },
}

interface SoloAnswerProps {
  story: PlayedStory
  answer: Answer
  sending: boolean
  handsFree: boolean
  onListening: (listening: boolean) => void
  onPick: (option: number) => void
  onSay: (text: string, spoken: boolean, show?: string) => void
  /** What the player has found so far. */
  evidence: readonly HeldItem[]
  /** What they hold up while they talk. */
  shown: string | undefined
  onShow: (id: string | undefined) => void
  onSearch: () => void
  /** There is something to look at in this place. */
  canSearch: boolean
  onDeal: (id: string) => void
  onMap: () => void
  meters: readonly ShownMeter[]
  /** Everybody else on stage. */
  near: SoloTurnResponse['cast']
  whispering: Whispering
}

/** Talk your way out of it, or tap one of the written answers. */
export function SoloAnswer({
  answer,
  sending,
  onPick,
  onSay,
  evidence,
  shown,
  onShow,
  onSearch,
  canSearch,
  onDeal,
  onMap,
  meters,
  near,
  whispering,
  ...talking
}: SoloAnswerProps) {
  const { t } = useTranslation('solo')
  const { say, prompt, options, deals, map } = answer
  const perform = useMoment()
  const [picked, setPicked] = useState<number>()
  return (
    <section
      aria-label={prompt}
      className="relative z-20 flex w-full max-w-5xl flex-col gap-2 rounded-card bg-ink/85 p-3"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="font-display text-label font-bold text-marquee">
          {sending && say ? (
            <SuspenseLine name={say.to} others={near.map(({ name }) => name)} />
          ) : (
            prompt
          )}
        </p>
        {say?.talk && <Needle talk={say.talk} name={say.to} />}
        {map && (
          <Button
            size="sm"
            variant="secondary"
            className="whitespace-nowrap"
            disabled={sending}
            onClick={onMap}
          >
            {t('map.go')}
          </Button>
        )}
      </div>
      {!sending && <Earshot near={near} whispering={whispering} />}
      {deals && <Deals deals={deals} isBusy={sending} onDeal={onDeal} />}
      <ul data-options className="grid auto-cols-fr gap-2 empty:hidden md:grid-flow-col">
        {options.map(({ index, label, tone, missing, stirs = [] }) => {
          const isLocked = missing?.some((id) => evidence.every((thing) => thing.id !== id))
          return (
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
                  if (isLocked) {
                    play('boing')
                    return onSearch()
                  }
                  perform(tone ?? 'plain')
                  setPicked(index)
                  onPick(index)
                }}
                className={`flex size-full min-h-11 cursor-pointer items-baseline gap-2 rounded-md border-2 border-t-4 border-cream/20 bg-ink-soft px-3 py-1.5 text-left text-label text-cream transition-[translate,border-color] duration-fast hover:-translate-y-0.5 hover:border-cream focus-visible:outline-3 focus-visible:outline-cream active:translate-y-0.5 disabled:pointer-events-none motion-reduce:transition-none md:flex-col md:gap-0.5 ${tone ? TONE[tone].edge : ''} ${tone === 'risky' ? 'motion-safe:hover:animate-shiver' : ''} ${sending && picked === index ? 'scale-105 border-marquee motion-safe:animate-glow' : 'disabled:opacity-40'}`}
              >
                {!isLocked && tone && (
                  <span
                    className={`shrink-0 font-display text-caption font-bold ${TONE[tone].text}`}
                  >
                    {t(`tone.${tone}`)}
                  </span>
                )}
                {isLocked ? (
                  <span className="text-cream-dim">
                    <span aria-hidden="true">🔒</span> {t('search.locked')}
                  </span>
                ) : (
                  keepThaiWords(label)
                )}
                {!isLocked && <Stirs moved={stirs.flatMap((at) => meters[at] ?? [])} />}
              </button>
            </motion.li>
          )
        })}
      </ul>
      {options.length === 0 && !say && canSearch && (
        <Button size="lg" disabled={sending} onClick={onSearch}>
          {t('search.lookAround')}
        </Button>
      )}
      {say && evidence.length > 0 && (
        <EvidenceRow
          label={t('search.show', { name: say.to })}
          things={evidence}
          shown={shown}
          onShow={onShow}
        />
      )}
      {say && (
        <SayBox
          say={say}
          sending={sending}
          onSay={(text, spoken) => {
            perform(shown ? 'shown' : 'said')
            onSay(text, spoken, shown)
          }}
          {...talking}
        />
      )}
    </section>
  )
}

/** Which meters an answer will move. Which way is for the player to guess. */
function Stirs({ moved }: { moved: readonly ShownMeter[] }) {
  const { t } = useTranslation('solo')
  if (moved.length === 0) return null
  const names = moved.map(({ label }) => label).join(', ')
  return (
    <span className="ml-auto shrink-0 md:mt-auto" title={t('meter.stirs', { names })}>
      <span aria-hidden="true">{moved.map(lookOf).join(' ')}</span>
      <span className="sr-only">{t('meter.stirs', { names })}</span>
    </span>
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
          transition={{ type: 'spring', stiffness: 180, damping: 7 }}
          className="absolute -inset-y-1 w-1.5 -translate-x-1/2 rounded-pill bg-cream"
        />
      </div>
      <span
        className={`font-display text-caption font-bold ${left === 1 ? 'text-onair motion-safe:animate-pulse' : 'text-cream'}`}
      >
        {t(left === 1 ? 'talk.last' : 'talk.left', { left })}
      </span>
    </div>
  )
}
