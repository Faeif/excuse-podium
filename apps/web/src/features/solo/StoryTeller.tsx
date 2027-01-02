import type { PlacedThing, SoloBeat, SoloTurnResponse, ThingAct } from '@ep/contracts'
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { preload } from 'react-dom'
import { direct, type Held, heldAt } from '../../stage/effects/direct.ts'
import { useEffectStrength } from '../../stage/effects/useEffectSettings.ts'
import { clipUrl } from '../library/useFilming.ts'
import { BeforeLine } from './BeforeLine.tsx'
import { PassedToast } from './Deals.tsx'
import { heardFrom } from './heardFrom.ts'
import { overlapOf } from './lineRest.ts'
import { MeterGoals } from './MeterGoals.tsx'
import { MeterMoment } from './MeterMoment.tsx'
import { NotedToast } from './NotedToast.tsx'
import { isLook } from './Script.tsx'
import { isDone, lookableIn, SearchPlace } from './SearchPlace.tsx'
import { type Carried, SoloHud } from './SoloHud.tsx'
import { SoloReader } from './SoloReader.tsx'
import { SoloStage } from './SoloStage.tsx'
import { useSceneSound } from './useSceneSound.ts'
import { bagOf, linesSoFar, onStage, type PastLine } from './useSoloGame.ts'
import { useSoloVoice } from './useSoloVoice.ts'

const LEAD_IN = 3

/** Starts looking around, with one of the player's tools in hand or without. */
export type Search = (tool?: string) => void

interface StoryTellerProps {
  turn: SoloTurnResponse
  beat: number
  past: PastLine[]
  onReadTo: (beat: number) => void
  /** Where leaving goes. Without it nobody can leave from here. */
  home?: string
  /** What decided this turn, shown over its first lines. */
  verdict: ReactNode
  /** The player's own words, while nobody has answered them. */
  flying?: ReactNode
  ending: ReactNode
  /** What comes after the last line. */
  children: (voice: ReturnType<typeof useSoloVoice>, search: Search) => ReactNode
  /** Lets the player look around. Without it the things in a place are only there to be seen. */
  onFind?: (id: string) => void
  /** Leaves through a door in the place. */
  onOpenDoor?: (thing: string) => void
  /** The player's phone, bag and map, while one of them is out. */
  carried?: (what: Carried, onClose: () => void, search: Search | undefined) => ReactNode
  /** What just came in on the player's phone, and a way to read it. */
  news?: { count: number; show: (open: () => void) => ReactNode } | undefined
  /** Extra controls placed in the top bar (live watch, guest preview badge). */
  hudExtra?: ReactNode
  /** Overlay elements rendered above the stage (such as live friend heckles). */
  overlay?: ReactNode
  /** External mute lock (e.g., Studio preview mute toggle). */
  forceMuted?: boolean | undefined
}

/** Plays the lines of one turn on stage, with everything that goes with them. */
export function StoryTeller({
  turn,
  beat,
  past,
  onReadTo,
  home,
  verdict,
  flying,
  ending,
  children,
  onFind,
  onOpenDoor,
  carried,
  news,
  hudExtra,
  overlay,
  forceMuted,
}: StoryTellerProps) {
  const { next, beats, state } = turn
  const line = beats[beat]
  const lines = linesSoFar(turn, beat, past)
  const said = lines.at(-1)
  const present = onStage(lines)
  const directions = useMemo(() => direct(turn.beats, turn.verdict), [turn])
  const direction = directions[beat]
  const { before, passBefore } = useBefore(turn, line)
  const voice = useSoloVoice(before ? undefined : line, {
    ...heardFrom(present, line),
    overlapMs: line && beats[beat + 1] ? overlapOf(line) : 0,
    upNext: beats[beat + 1] ? beats[beat + 1]?.voice : thinkingIn(turn),
    forceMuted,
  })
  const { music, mood } = useHeld(turn, beat)
  const here = (line ?? beats.at(-1))?.place
  const place = here?.backdrop
  const [searching, setSearching] = useState<{ tool?: string | undefined } | null>(null)
  const search = useCallback<Search>((tool) => setSearching({ tool }), [])
  const [out, setOut] = useState<Carried | null>(null)
  const bag = useMemo(() => bagOf(turn), [turn])
  const canSearch = onFind && lookableIn(here).length > 0
  const unseen = lookableIn(here).filter((thing) => !isDone(thing, state.clues))
  const isLastTry = next.kind === 'answer' && next.say?.talk?.left === 1
  useSceneSound(voice.mixer, voice.soundOn, place, music ?? (isLastTry ? 'tense' : undefined))
  return (
    <SoloStage
      turn={turn}
      beat={beat}
      present={present}
      directions={directions}
      mood={mood}
      isHeld={before !== null}
      isSpeaking={voice.isSpeaking}
      isVoiced={voice.isVoiced}
      onCue={(cue) => voice.mixer.playSfx(cue)}
      onSound={(sound) => voice.mixer.playSound(sound)}
      getVoiceRmsLevel={voice.getVoiceRmsLevel}
      header={
        <SoloHud
          home={home}
          turn={turn}
          soundOn={voice.soundOn}
          onToggleSound={voice.toggleSound}
          extra={hudExtra}
          belowMeters={
            !before && past.length === 0 && isLeadIn(turn, beat) ? (
              <MeterGoals meters={turn.meters} />
            ) : null
          }
          {...(carried && {
            carries: {
              bag: bag.length,
              hasMap: next.kind === 'answer' && next.map !== undefined,
              news: news?.count ?? 0,
            },
            onTakeOut: setOut,
          })}
        />
      }
    >
      {before ? (
        <BeforeLine key={beat} {...before} hasSound={voice.soundOn} onDone={passBefore} />
      ) : !line && next.kind === 'ending' ? (
        ending
      ) : (
        <div className="flex flex-col items-center gap-3 p-3 pb-5 md:p-6">
          {/* No height of its own, so the cast keeps standing behind the words; right above the reading buttons. */}
          <div className="pointer-events-none relative z-10 h-0 w-full">
            <div className="absolute inset-x-0 bottom-10 flex flex-col items-center gap-2">
              {flying}
              {beat <= 1 && verdict}
              {beat <= 1 && (
                <MeterMoment meters={turn.meters} onCue={(cue) => voice.mixer.playSfx(cue)} />
              )}
              {beat <= 1 && turn.passed && <PassedToast passed={turn.passed} />}
              {beat <= 1 && turn.noted && <NotedToast turn={turn} noted={turn.noted} />}
            </div>
          </div>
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
            isPaused={searching !== null || out !== null}
            search={
              canSearch
                ? { open: () => search(), unseen: unseen.length, act: sharedAct(unseen) }
                : undefined
            }
          >
            {children(voice, search)}
          </SoloReader>
        </div>
      )}
      {overlay}
      {!out && news?.show(() => setOut('phone'))}
      {out && carried?.(out, () => setOut(null), canSearch ? search : undefined)}
      {searching && here && onFind && (
        <SearchPlace
          place={here}
          mood={mood}
          found={state.clues}
          phones={turn.phones}
          items={turn.items}
          bag={bag}
          helper={turn.cast.find(({ id }) => id === turn.helper)}
          onOpenDoor={
            here.name === beats.at(-1)?.place.name && next.kind === 'answer'
              ? onOpenDoor
              : undefined
          }
          startWith={searching.tool}
          onFind={onFind}
          onClose={() => setSearching(null)}
        />
      )}
    </SoloStage>
  )
}

/** What all of these things ask for, so that a place can say more than "search". */
function sharedAct(things: readonly PlacedThing[]): ThingAct | undefined {
  const [first, ...others] = things.map(({ act }) => act)
  return others.every((act) => act === first) ? first : undefined
}

/** The lines right before an answer, while there is still room on a phone. */
const isLeadIn = ({ beats, next }: SoloTurnResponse, beat: number) =>
  next.kind === 'answer' && beat >= beats.length - 1 - LEAD_IN && beat < beats.length - 1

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
