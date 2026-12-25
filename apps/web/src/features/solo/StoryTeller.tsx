import type { SoloBeat, SoloTurnResponse } from '@ep/contracts'
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { preload } from 'react-dom'
import { direct, type Held, heldAt } from '../../stage/effects/direct.ts'
import { useEffectStrength } from '../../stage/effects/useEffectSettings.ts'
import { clipUrl } from '../library/useFilming.ts'
import { BeforeLine } from './BeforeLine.tsx'
import { heardFrom } from './heardFrom.ts'
import { overlapOf } from './lineRest.ts'
import { isLook } from './Script.tsx'
import { SoloHud } from './SoloHud.tsx'
import { SoloReader } from './SoloReader.tsx'
import { SoloStage } from './SoloStage.tsx'
import { useSceneSound } from './useSceneSound.ts'
import { linesSoFar, type PastLine } from './useSoloGame.ts'
import { useSoloVoice } from './useSoloVoice.ts'

interface StoryTellerProps {
  turn: SoloTurnResponse
  beat: number
  past: PastLine[]
  onReadTo: (beat: number) => void
  /** Where leaving goes. Without it nobody can leave from here. */
  home?: string
  /** What decided this turn, shown over its first lines. */
  verdict: ReactNode
  ending: ReactNode
  /** What comes after the last line. */
  children: (voice: ReturnType<typeof useSoloVoice>) => ReactNode
}

/** Plays the lines of one turn on stage, with everything that goes with them. */
export function StoryTeller({
  turn,
  beat,
  past,
  onReadTo,
  home,
  verdict,
  ending,
  children,
}: StoryTellerProps) {
  const { next, beats, state } = turn
  const line = beats[beat]
  const lines = linesSoFar(turn, beat, past)
  const said = lines.at(-1)
  const directions = useMemo(() => direct(turn.beats, turn.verdict), [turn])
  const direction = directions[beat]
  const { before, passBefore } = useBefore(turn, line)
  const voice = useSoloVoice(before ? undefined : line, {
    ...heardFrom(turn, line),
    overlapMs: line && beats[beat + 1] ? overlapOf(line) : 0,
    upNext: beats[beat + 1] ? beats[beat + 1]?.voice : thinkingIn(turn),
  })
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
        ending
      ) : (
        <div className="flex flex-col items-center gap-3 p-3 pb-5 md:p-6">
          {/* The reading buttons float in the room left below it. */}
          <div className="mb-12 empty:hidden">{beat <= 1 && verdict}</div>
          <p aria-live="polite" className="sr-only">
            {said?.name} {said?.say.replaceAll('*', '')}
          </p>
          <SoloReader
            key={`${state.nodeId}-${state.talk?.said.length ?? 0}-${beat}`}
            turn={turn}
            beat={beat}
            lines={lines}
            voice={voice}
            look={direction?.effects.map(({ id }) => id).find(isLook)}
            isOpening={direction?.opening !== undefined}
            onReadTo={onReadTo}
          >
            {children(voice)}
          </SoloReader>
        </div>
      )}
    </SoloStage>
  )
}

const thinkingIn = ({ next }: SoloTurnResponse) =>
  next.kind === 'answer' ? next.say?.thinking : undefined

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
