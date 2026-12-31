import type { SoloBeat, SoloTurnResponse, ThingAct } from '@ep/contracts'
import { useReducedMotion } from 'motion/react'
import { type ReactNode, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { play } from '../../sfx/sfx.ts'
import { Button } from '../../ui/Button.tsx'
import { Modal } from '../../ui/Modal.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import { updatePreferences, usePreferences } from '../settings/preferencesStore.ts'
import { StoryPace } from '../settings/StoryPace.tsx'
import { restAfterVoice } from './lineRest.ts'
import { restTime, useLineReveal } from './lineReveal.ts'
import type { LineLook } from './Script.tsx'
import { ShareDialog } from './ShareDialog.tsx'
import { SoloLine } from './SoloLine.tsx'
import { Spoken } from './Spoken.tsx'
import type { SharedLine } from './shareCard.ts'
import { type PastLine, shareable } from './useSoloGame.ts'

/** One line coming up on stage: a tap finishes it, the next tap goes on. */
export function SoloReader({
  turn,
  beat,
  lines,
  voice,
  look,
  isOpening,
  onReadTo,
  isPaused = false,
  search,
  children,
}: {
  turn: SoloTurnResponse
  beat: number
  /** Everything said so far. */
  lines: PastLine[]
  voice: { isVoiced: boolean; isSpeaking: boolean; isHeard: boolean }
  look: LineLook | undefined
  isOpening: boolean
  onReadTo: (beat: number) => void
  /** Something else has the player's attention, so the story does not run on. */
  isPaused?: boolean
  search?: Search | undefined
  /** The player's answer, once the last line is up. */
  children: ReactNode
}) {
  const { textSpeed, autoPlay, reducedMotion } = usePreferences()
  const isCalm = useReducedMotion() || reducedMotion
  const words = keepThaiWords((turn.beats[beat] as SoloBeat).say)
  const { shown, isDone, finish } = useLineReveal(
    words,
    isCalm ? 'instant' : textSpeed,
    voice.isVoiced,
  )
  const [isLookingBack, setIsLookingBack] = useState(false)
  const [startedAt] = useState(() => performance.now())
  const holdMs = turn.beats[beat]?.stage?.ms ?? 0
  const isLast = beat >= turn.beats.length - 1
  const goesOn = autoPlay && !isLast && isDone && !voice.isSpeaking && !isLookingBack && !isPaused

  useEffect(() => {
    if (!goesOn) return
    const line = turn.beats[beat] as SoloBeat
    const rest = voice.isHeard ? restAfterVoice(line, turn.beats[beat + 1]) : restTime(words)
    const wait = Math.max(rest, startedAt + holdMs - performance.now())
    const timer = setTimeout(() => onReadTo(beat + 1), wait)
    return () => clearTimeout(timer)
  }, [goesOn, voice.isHeard, words, turn, beat, onReadTo, startedAt, holdMs])

  const tap = () => {
    if (!isDone) return finish()
    play('tap')
    onReadTo(beat + 1)
  }
  return (
    <>
      <ReaderTools
        turn={turn}
        lines={lines}
        isOpen={isLookingBack}
        onOpen={setIsLookingBack}
        search={search}
        onSkip={isLast ? undefined : () => onReadTo(turn.beats.length - 1)}
      />
      {/* The page reads the whole line out to screen readers once, not letter by letter. */}
      <div aria-hidden="true" data-line className="flex w-full flex-col items-center">
        <SoloLine
          turn={turn}
          beat={beat}
          words={words}
          shown={shown}
          look={look}
          isOpening={isOpening}
        />
      </div>
      {isLast && isDone && turn.next.kind === 'answer' ? (
        <div className="flex w-full animate-arrive flex-col items-center gap-3">{children}</div>
      ) : (
        !isLookingBack && <NextLine onNext={tap} />
      )}
    </>
  )
}

/** How to look around in the place, and how much there is still to see. */
interface Search {
  open: () => void
  unseen: number
  /** What there is to do, when it is the same for everything. */
  act?: ThingAct | undefined
}

function ReaderTools({
  turn,
  lines,
  isOpen,
  onOpen,
  onSkip,
  search,
}: {
  turn: SoloTurnResponse
  lines: PastLine[]
  isOpen: boolean
  onOpen: (isOpen: boolean) => void
  onSkip: (() => void) | undefined
  search: Search | undefined
}) {
  const { t } = useTranslation('solo')
  const { autoPlay } = usePreferences()
  const [shared, setShared] = useState<SharedLine | null>(null)
  return (
    <>
      {/* In-flow reading toolbar directly above the dialogue card so it never collides with speaker avatars on 390px viewports. */}
      <div className="relative z-20 flex w-full max-w-3xl items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {search && (
            <Button
              size="sm"
              onClick={search.open}
              variant={search.unseen > 0 ? 'primary' : 'secondary'}
              className={onSkip ? 'max-sm:hidden' : ''}
            >
              <Sticker id="sticker.search" size="xs" />
              {search.unseen === 0
                ? t('search.again')
                : search.act
                  ? `${t(`verb.${search.act}`)} (${search.unseen})`
                  : t('search.open', { count: search.unseen })}
            </Button>
          )}
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          <Button variant="secondary" size="sm" onClick={() => onOpen(true)}>
            {t('pace.back')}
          </Button>
          {onSkip && (
            <>
              <Button
                variant="secondary"
                size="sm"
                aria-pressed={autoPlay}
                onClick={() => updatePreferences({ autoPlay: !autoPlay })}
              >
                {t(autoPlay ? 'pace.pause' : 'pace.resume')}
              </Button>
              <Button variant="secondary" size="sm" onClick={onSkip}>
                {t('pace.skip')}
              </Button>
            </>
          )}
        </div>
      </div>
      <Modal open={isOpen} title={t('pace.back')} onClose={() => onOpen(false)}>
        <ol
          ref={(list) => list?.scrollTo(0, list.scrollHeight)}
          className="flex max-h-[45dvh] flex-col gap-3 overflow-y-auto"
        >
          {lines.map((line, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: lines are only ever added at the end
            <li key={index} className="text-body text-cream">
              {(line.isYou || line.name) && (
                <strong className="mr-2 font-display text-marquee">
                  {line.isYou ? t('you') : line.name}
                </strong>
              )}
              {line.name && !line.isYou ? (
                <Spoken text={keepThaiWords(line.say)} isInline />
              ) : (
                keepThaiWords(line.say.replaceAll('*', ''))
              )}
              {line.name && (
                <button
                  type="button"
                  aria-label={t('share.line', { name: line.name })}
                  onClick={() => setShared(shareable(turn, lines, index))}
                  className="ml-1 inline-flex size-11 cursor-pointer items-center justify-center rounded-pill align-middle text-lead hover:bg-cream/10 focus-visible:outline-3 focus-visible:outline-cream"
                >
                  <span aria-hidden="true">📸</span>
                </button>
              )}
            </li>
          ))}
        </ol>
        <div className="mt-4 border-t-2 border-ink pt-4">
          <StoryPace />
        </div>
      </Modal>
      {shared && <ShareDialog line={shared} onClose={() => setShared(null)} />}
    </>
  )
}

/** The whole stage is a tap target; it stays apart from the button, which moves on hover. */
function NextLine({ onNext }: { onNext: () => void }) {
  const { t } = useTranslation('solo')
  return (
    <>
      <button
        type="button"
        aria-hidden="true"
        tabIndex={-1}
        onClick={onNext}
        className="absolute inset-0 z-10 cursor-pointer"
      />
      <Button size="lg" autoFocus className="relative z-10" onClick={onNext}>
        {t('next')}
      </Button>
    </>
  )
}
