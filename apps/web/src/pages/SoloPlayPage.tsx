import { sceneSoundOf } from '@ep/assets'
import type { SoloTurnResponse } from '@ep/contracts'
import { motion } from 'motion/react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'wouter'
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
import { direct } from '../stage/effects/direct.ts'
import { Button, buttonClass, StageFrame } from '../ui/index.ts'

const themeOf = (backdrop: string) => sceneSoundOf(backdrop)?.theme ?? 'playful'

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
  const directions = useMemo(() => direct(turn.beats, themeOf, turn.verdict), [turn])
  const direction = directions[beat]
  const [talksOutLoud, setTalksOutLoud] = useState(false)
  const voice = useSoloVoice(line)
  const place = (line ?? beats.at(-1))?.place.backdrop
  const isLastTry = next.kind === 'answer' && next.say?.talk?.left === 1
  useSceneSound(voice.mixer, voice.soundOn, place, isLastTry ? 'tense' : undefined)
  return (
    <SoloStage
      turn={turn}
      beat={beat}
      directions={directions}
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
      {!line && next.kind === 'ending' ? (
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
            look={direction?.effects.find(isLook)}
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
