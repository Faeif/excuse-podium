import type { SoloBeat, SoloTurnResponse } from '@ep/contracts'
import { motion } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { preload } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'wouter'
import { clipUrl } from '../features/library/useFilming.ts'
import { BeforeLine } from '../features/solo/BeforeLine.tsx'
import { isLook } from '../features/solo/Script.tsx'
import { SoloAnswer } from '../features/solo/SoloAnswer.tsx'
import { SoloEnding } from '../features/solo/SoloEnding.tsx'
import { SoloHud } from '../features/solo/SoloHud.tsx'
import { SoloReader } from '../features/solo/SoloReader.tsx'
import { SoloStage } from '../features/solo/SoloStage.tsx'
import { storyPath } from '../features/solo/storyPath.ts'
import { useSceneSound } from '../features/solo/useSceneSound.ts'
import { linesSoFar, type SoloGame, useSoloGame } from '../features/solo/useSoloGame.ts'
import { useSoloVoice } from '../features/solo/useSoloVoice.ts'
import { direct, type Held, heldAt } from '../stage/effects/direct.ts'
import { useEffectStrength } from '../stage/effects/useEffectSettings.ts'
import { Button, buttonClass, StageFrame } from '../ui/index.ts'

export function SoloPlayPage() {
  const { id } = useParams<{ id: string }>()
  return <SoloPlayer key={id} id={id} home={storyPath(id)} />
}

interface SoloPlayerProps {
  id: string
  /** Where leaving goes. */
  home: string
  /** A creator trying their own unpublished story. */
  isDraft?: boolean
}

export function SoloPlayer({ id, home, isDraft = false }: SoloPlayerProps) {
  const { t } = useTranslation('solo')
  const solo = useSoloGame(id, isDraft)
  const { game, restart } = solo

  if (game.status === 'playing') {
    return <Playing id={id} home={home} isDraft={isDraft} game={game} solo={solo} />
  }
  return (
    <StageFrame>
      <div role="status" className="flex flex-col items-center gap-4 py-16 text-center">
        <p className="font-display text-title font-bold text-cream">{t(game.status)}</p>
        {game.status === 'failed' && <Button onClick={restart}>{t('retry')}</Button>}
        {game.status === 'adults' && (
          <Link href={home} className={buttonClass()}>
            {t('adultsAsk')}
          </Link>
        )}
        {game.status === 'missing' && (
          <Link href={isDraft ? home : '/episodes'} className={buttonClass()}>
            {t(isDraft ? 'draft.back' : 'browse')}
          </Link>
        )}
      </div>
    </StageFrame>
  )
}

function Playing({
  id,
  home,
  isDraft,
  game,
  solo,
}: Required<SoloPlayerProps> & {
  game: Extract<SoloGame, { status: 'playing' }>
  solo: ReturnType<typeof useSoloGame>
}) {
  const { t } = useTranslation('solo')
  const { restart, decide, readTo } = solo
  const { turn, beat, past, sending, newEnding } = game
  const { next, beats, state } = turn
  const line = beats[beat]
  const lines = linesSoFar(turn, beat, past)
  const said = lines.at(-1)
  const directions = useMemo(() => direct(turn.beats, turn.verdict), [turn])
  const direction = directions[beat]
  const [talksOutLoud, setTalksOutLoud] = useState(false)
  const { before, passBefore } = useBefore(turn, line)
  const voice = useSoloVoice(before ? undefined : line)
  const { music, mood } = useHeld(turn, beat)
  const place = (line ?? beats.at(-1))?.place.backdrop
  const isLastTry = next.kind === 'answer' && next.say?.talk?.left === 1
  useSceneSound(voice.mixer, voice.soundOn, place, music ?? (isLastTry ? 'tense' : undefined))
  return (
    <SoloStage
      turn={turn}
      beat={beat}
      directions={directions}
      mood={mood}
      isHeld={before !== null}
      isSpeaking={voice.isSpeaking}
      isVoiced={voice.isVoiced}
      onCue={(cue) => voice.mixer.playSfx(cue)}
      getVoiceRmsLevel={voice.getVoiceRmsLevel}
      header={
        <SoloHud
          home={home}
          turn={turn}
          soundOn={voice.soundOn}
          onToggleSound={voice.toggleSound}
        />
      }
    >
      {before ? (
        <BeforeLine key={beat} {...before} hasSound={voice.soundOn} onDone={passBefore} />
      ) : !line && next.kind === 'ending' ? (
        <SoloEnding
          storyId={id}
          home={home}
          isDraft={isDraft}
          ending={next}
          isNew={newEnding}
          onRestart={restart}
        />
      ) : (
        <div className="flex flex-col items-center gap-3 p-3 pb-5 md:p-6">
          <Verdict turn={turn} beat={beat} />
          <p aria-live="polite" className="sr-only">
            {said?.name} {said?.say}
          </p>
          <SoloReader
            key={`${state.nodeId}-${state.talk?.said.length ?? 0}-${beat}`}
            turn={turn}
            beat={beat}
            lines={lines}
            voice={voice}
            look={direction?.effects.map(({ id }) => id).find(isLook)}
            isOpening={direction?.opening !== undefined}
            onReadTo={readTo}
          >
            {next.kind === 'answer' && (
              <>
                {sending === 'failed' && (
                  <p role="alert" className="text-body text-onair">
                    {t('sendFailed')}
                  </p>
                )}
                <SoloAnswer
                  key={`${state.nodeId}-${state.talk?.said.length ?? 0}`}
                  story={{ id, version: state.version }}
                  answer={next}
                  sending={sending === 'yes'}
                  handsFree={talksOutLoud && state.talk !== undefined && !voice.isSpeaking}
                  onListening={voice.setListening}
                  onPick={(option) => {
                    voice.hush()
                    decide({ kind: 'choice', option })
                  }}
                  onSay={(text, spoken) => {
                    voice.hush()
                    setTalksOutLoud(spoken)
                    decide({ kind: 'say', text })
                  }}
                />
              </>
            )}
          </SoloReader>
        </div>
      )}
    </SoloStage>
  )
}

/** What still has to be shown before the line. Clips that come later are fetched already. */
function useBefore({ beats }: SoloTurnResponse, line: SoloBeat | undefined) {
  const [seen, setSeen] = useState<SoloBeat>()
  const passBefore = useCallback(() => setSeen(line), [line])
  // Without motion there are no clips either.
  const hasMotion = useEffectStrength() > 0
  useEffect(() => {
    if (!hasMotion) return
    for (const { stage } of beats)
      if (stage?.clip) preload(clipUrl(stage.clip), { as: 'fetch', crossOrigin: 'anonymous' })
  }, [beats, hasMotion])
  const card = line?.stage?.card
  const clip = hasMotion ? line?.stage?.clip : undefined
  return { before: line !== seen && (clip || card) ? { clip, card } : null, passBefore }
}

/** The music and mood on stage now, carried over from the turn before while the place stays. */
function useHeld({ beats }: SoloTurnResponse, beat: number): Held {
  const latest = useRef<Held>(undefined)
  // biome-ignore lint/correctness/useExhaustiveDependencies: read once, when a new turn begins
  const before = useMemo(() => latest.current, [beats])
  const held = {
    place: beats[Math.min(beat, beats.length - 1)]?.place.name,
    music: heldAt(beats, beat, 'music', before),
    mood: heldAt(beats, beat, 'mood', before),
  }
  useEffect(() => {
    latest.current = held
  })
  return held
}

/** Tells the player whether their own words worked and which rule decided it. */
function Verdict({ turn, beat }: { turn: SoloTurnResponse; beat: number }) {
  const { t } = useTranslation('solo')
  const { verdict } = turn
  if (!verdict || beat > 1) return null
  return (
    <motion.p
      role="status"
      initial={{ scale: 1.8, rotate: 6, opacity: 0 }}
      animate={{ scale: 1, rotate: -2, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 460, damping: 20 }}
      className={`rounded-md border-3 border-ink px-4 py-2 font-display text-lead font-black ${verdict.believed ? 'bg-saved text-ink' : 'bg-onair text-cream'}`}
    >
      {verdict.believed
        ? t(verdict.word ? 'believedWord' : 'believed', { word: verdict.word })
        : t(`doubted.${verdict.reason ?? 'not-convincing'}`, { word: verdict.word })}
    </motion.p>
  )
}
