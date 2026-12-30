import type { AnswerTone, HeldItem, SandboxWidget, SoloTurnResponse } from '@ep/contracts'
import { motion } from 'motion/react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { play } from '../../sfx/sfx.ts'
import { useMoment } from '../../stage/effects/moments.ts'
import {
  Button,
  ChoiceDock,
  PromptRibbon,
  type ToneChoiceAccent,
  ToneChoiceCard,
} from '../../ui/index.ts'
import { ChallengePanel, CountdownBar } from './ChallengeControls.tsx'
import { Deals } from './Deals.tsx'
import { Earshot, type Whispering } from './Earshot.tsx'
import { EvidenceRow } from './EvidenceRow.tsx'
import { lookOf, type ShownMeter } from './meters.ts'
import { SayBox } from './SayBox.tsx'
import { SuspenseLine } from './Suspense.tsx'
import type { PlayedStory } from './soloApi.ts'

type Answer = Extract<SoloTurnResponse['next'], { kind: 'answer' }>
type Talk = NonNullable<NonNullable<Answer['say']>['talk']>

const TONE_ACCENT: Record<AnswerTone, ToneChoiceAccent> = {
  sweet: 'drama',
  playful: 'chaos',
  risky: 'onair',
  bold: 'saved',
  honest: 'saved',
  kind: 'drama',
  dodge: 'logic',
  blame: 'onair',
  bluff: 'marquee',
  sneaky: 'logic',
  silent: 'ink',
}

interface SoloAnswerProps {
  story: PlayedStory
  answer: Answer
  sending: boolean
  handsFree: boolean
  onListening: (listening: boolean) => void
  onPick: (option: number) => void
  onSay: (text: string, spoken: boolean, show?: string) => void
  onInput?: (text: string, triesUsed: number) => void
  onSlider?: (value: number) => void
  onEvidence?: (itemId: string) => void
  onMinigame?: (outcome: 'great' | 'win' | 'lose', score?: number) => void
  /** What the player has found so far. */
  evidence: readonly HeldItem[]
  /** Sandboxed minigame/device widgets available in this story. */
  widgets?: readonly SandboxWidget[] | undefined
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
  onInput,
  onSlider,
  onEvidence,
  onMinigame,
  evidence,
  widgets,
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
  const { say, prompt, options, deals, map, timerSec, timeoutIndex, challenge } = answer
  const perform = useMoment()
  const [picked, setPicked] = useState<number>()
  return (
    <ChoiceDock
      ariaLabel={prompt}
      header={
        <PromptRibbon
          trailing={
            (say?.talk || map) && (
              <>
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
              </>
            )
          }
        >
          {sending && say ? (
            <SuspenseLine name={say.to} others={near.map(({ name }) => name)} />
          ) : (
            keepThaiWords(prompt)
          )}
        </PromptRibbon>
      }
      meta={
        (!sending || deals) && (
          <div className="flex flex-wrap items-center gap-2">
            {!sending && <Earshot near={near} whispering={whispering} />}
            {deals && <Deals deals={deals} isBusy={sending} onDeal={onDeal} />}
          </div>
        )
      }
    >
      {timerSec && timeoutIndex !== undefined && (
        <CountdownBar
          seconds={timerSec}
          paused={sending}
          onExpire={() => {
            if (!sending) onPick(timeoutIndex)
          }}
        />
      )}
      {challenge && (
        <ChallengePanel
          challenge={challenge}
          evidence={evidence}
          widgets={widgets}
          disabled={sending}
          onInput={(text, tries) => onInput?.(text, tries)}
          onSlider={(value) => onSlider?.(value)}
          onEvidence={(itemId) => onEvidence?.(itemId)}
          onMinigame={(outcome, score) => onMinigame?.(outcome, score)}
        />
      )}
      <ul
        data-options
        className="grid auto-cols-fr gap-1 empty:hidden sm:gap-1.5 md:grid-flow-col md:gap-2"
      >
        {options.map(({ index, label, tone, watchers, missing, stirs = [] }, listIdx) => {
          const isLocked = missing?.some((id) => evidence.every((thing) => thing.id !== id))
          return (
            <motion.li
              key={label}
              initial={{ y: 12, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 380, damping: 26, delay: index * 0.05 }}
            >
              <ToneChoiceCard
                indexLabel={listIdx + 1}
                badge={tone ? t(`tone.${tone}`) : undefined}
                accent={tone ? TONE_ACCENT[tone] : 'marquee'}
                locked={isLocked}
                selected={sending && picked === index}
                shiverOnHover={tone === 'risky'}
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
                footer={
                  !isLocked ? (
                    <span className="inline-flex items-center gap-1.5">
                      {watchers && watchers.length > 0 && (
                        <span className="rounded-pill bg-ink/80 px-1.5 py-0.5 text-caption text-marquee">
                          👀 {watchers.length}
                        </span>
                      )}
                      <Stirs moved={stirs.flatMap((at) => meters[at] ?? [])} />
                    </span>
                  ) : undefined
                }
              >
                {isLocked ? (
                  <>
                    <span aria-hidden="true">🔒</span> {t('search.locked')}
                  </>
                ) : (
                  keepThaiWords(label)
                )}
              </ToneChoiceCard>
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
    </ChoiceDock>
  )
}

/** Which meters an answer will move. Which way is for the player to guess. */
function Stirs({ moved }: { moved: readonly ShownMeter[] }) {
  const { t } = useTranslation('solo')
  if (moved.length === 0) return null
  const names = moved.map(({ label }) => label).join(', ')
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 rounded-pill border-2 border-ink bg-cream-warm px-1.5 py-0.5 text-caption"
      title={t('meter.stirs', { names })}
    >
      <span aria-hidden="true" className="leading-none">
        {moved.map(lookOf).join(' ')}
      </span>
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
