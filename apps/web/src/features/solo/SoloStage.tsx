import { type AssetId, assetSrcSet, assetUrl, hasAsset, sceneSoundOf } from '@ep/assets'
import {
  CAST_POSES,
  type SoloBeat,
  type SoloTurnResponse,
  type StagedSound,
  type StageMood,
} from '@ep/contracts'
import { motion } from 'motion/react'
import { type ReactNode, useEffect, useRef } from 'react'
import { preload } from 'react-dom'
import type { Cue } from '../../sfx/sfx.ts'
import { Air, MoodTint } from '../../stage/effects/Air.tsx'
import type { Direction } from '../../stage/effects/direct.ts'
import { StageMoments } from '../../stage/effects/moments.ts'
import { OwnEffects } from '../../stage/effects/OwnEffects.tsx'
import { useCrowdWords, useEffectStrength } from '../../stage/effects/useEffectSettings.ts'
import { useMoves } from '../../stage/effects/useMoves.ts'
import { useStageEffects, useStageMoments } from '../../stage/effects/useStageEffects.ts'
import { useStageSounds } from '../../stage/effects/useStageSounds.ts'
import { HeldUp } from '../../stage/HeldUp.tsx'
import { PlacePicture } from '../../stage/PlacePicture.tsx'
import { posed } from '../../stage/posed.ts'
import { plateForStagePreset } from '../../stage/renderers/stagePlates.ts'
import { SandboxHost } from '../../stage/SandboxHost.tsx'
import { SceneCast } from '../../stage/SceneCast.tsx'
import type { OnStage } from '../../stage/standing.ts'
import { StoryThemeProvider } from '../../stage/theme/StoryThemeProvider.tsx'
import { LazyThreeStage } from '../../stage/three/LazyThreeStage.tsx'
import { usePreferences } from '../settings/preferencesStore.ts'
import { lineLength } from './lineReveal.ts'

type Cast = SoloTurnResponse['cast']

function usePreloadCast(cast: Cast) {
  useEffect(() => {
    for (const member of cast) {
      if (
        member.visual &&
        member.visual.kind !== 'portrait' &&
        member.visual.kind !== 'living-portrait'
      ) {
        continue
      }
      for (const art of new Set(CAST_POSES.map((pose) => posed(member.portrait, pose)))) {
        if (hasAsset(art))
          preload(assetUrl(art, 1024), { as: 'image', imageSrcSet: assetSrcSet(art) })
      }
    }
  }, [cast])
}

/** Speculatively decodes upcoming scene backdrops in the current turn so transitions never hitch. */
function usePreloadTurnBackdrops(beats: readonly SoloBeat[], currentIndex: number) {
  useEffect(() => {
    if (typeof Image === 'undefined') return
    const upcoming = new Set<string>()
    for (let i = currentIndex + 1; i < Math.min(beats.length, currentIndex + 5); i++) {
      const b = beats[i]
      if (!b) continue
      const stage3d = b.place.stageVisual?.kind === 'stage-3d' ? b.place.stageVisual : undefined
      const plate = stage3d ? plateForStagePreset(stage3d.preset) : undefined
      const id = plate ?? (hasAsset(b.place.backdrop) ? (b.place.backdrop as AssetId) : undefined)
      if (id) upcoming.add(id)
    }
    for (const id of upcoming) {
      const img = new Image()
      img.decoding = 'async'
      img.src = assetUrl(id as AssetId, 1536)
      img.decode?.().catch(() => {})
    }
  }, [beats, currentIndex])
}

/** Whoever spoke last keeps the spotlight while the narrator or the player talks. */
export function spotlight(beats: readonly SoloBeat[], beat: number, cast: Cast): SoloBeat | null {
  const isCast = ({ who }: SoloBeat) => cast.some(({ id }) => id === who)
  return beats.slice(0, beat + 1).findLast(isCast) ?? null
}

export function SoloStage({
  turn,
  beat,
  present,
  directions,
  mood,
  isHeld,
  header,
  isSpeaking,
  isVoiced,
  getVoiceRmsLevel,
  onCue,
  onSound,
  children,
}: {
  turn: SoloTurnResponse
  beat: number
  /** Whoever has come on in this place, and where. */
  present: readonly OnStage[]
  directions: readonly Direction[]
  mood: StageMood | undefined
  /** Something covers the stage, so the line has not started yet. */
  isHeld: boolean
  isSpeaking: boolean
  /** The line is read out loud, so it takes its time. */
  isVoiced: boolean
  getVoiceRmsLevel: () => number
  onCue: (cue: Cue) => void
  onSound: (sound: StagedSound) => void
  header: ReactNode
  children: ReactNode
}) {
  usePreloadCast(turn.cast)
  usePreloadTurnBackdrops(turn.beats, beat)
  const stage = useRef<HTMLElement>(null)
  const { effects } = usePreferences()
  const strength = useEffectStrength()
  const words = useCrowdWords()
  const line = turn.beats[beat]
  const { place, who } = line ?? (turn.beats.at(-1) as SoloBeat)
  const latest = spotlight(turn.beats, beat, turn.cast)
  const speaker = present.some(({ id }) => id === latest?.who) ? latest : null
  const direction = directions[beat]
  const isOpening = direction?.opening !== undefined
  useStageEffects(stage, isHeld ? undefined : line, {
    direction,
    placeName: place.name,
    strength,
    lineMs: lineLength(line, isVoiced),
    words,
    onCue,
  })
  const perform = useStageMoments(stage, { strength, words, onSound })
  useStageSounds(isHeld ? undefined : line, lineLength(line, isVoiced), onSound)
  const moves = line?.stage?.moves
  const poses = useMoves(stage, moves, {
    run: line,
    ms: lineLength(line, isVoiced),
    // Without motion, everybody is where they end up.
    still: strength === 0 ? 1 : isHeld ? 0 : undefined,
  })
  const sound = sceneSoundOf(place.backdrop)
  const shadow = direction?.shots?.includes('shade') && nextSpeaker(turn, beat)
  const stage3d = place.stageVisual?.kind === 'stage-3d' ? place.stageVisual : undefined
  const stage2d = place.stageVisual?.kind === 'stage-2d' ? place.stageVisual : undefined
  const stage2dCode = stage2d
    ? (turn.rigs?.find((r) => r.id === stage2d.effectId)?.code ??
      turn.effects?.find((e) => e.id === stage2d.effectId)?.code)
    : undefined
  const plateBackdrop = stage3d ? plateForStagePreset(stage3d.preset) : undefined
  const effectiveBackdrop =
    plateBackdrop ?? (hasAsset(place.backdrop) ? (place.backdrop as AssetId) : undefined)
  const useFullThreeWorld = Boolean(
    stage3d && (stage3d.camera === 'orbit-slow' || Boolean(stage3d.sky) || Boolean(stage3d.floor)),
  )
  const blockyActors = present.flatMap(({ id }, idx, arr) => {
    const member = turn.cast.find((one) => one.id === id)
    if (member?.visual?.kind !== 'blocky-3d') return []
    const pose = poses[id] ?? poseIn(speaker, id, who)
    return [
      {
        id,
        name: member.name,
        pose,
        config: member.visual,
        isSpeaking: isSpeaking && speaker?.who === id && speaker?.who === who,
        slotIndex: idx,
        slotCount: arr.length,
      },
    ]
  })
  const needsThree = useFullThreeWorld || blockyActors.length > 0
  const activePose = speaker?.who ? (poses[speaker.who] ?? speaker.pose ?? 'neutral') : 'neutral'
  const cameraScale =
    activePose === 'shocked-rage'
      ? 1.06
      : stage3d?.camera === 'dramatic-low'
        ? 1.04
        : stage3d?.camera === 'over-shoulder'
          ? 1.03
          : 1.01
  const isBrightStage = Boolean(stage3d || stage2dCode)
  return (
    <StoryThemeProvider theme={turn.theme} className="min-h-dvh">
      <main
        ref={stage}
        className="relative isolate flex min-h-dvh flex-col overflow-clip bg-ink text-cream"
      >
        {stage2dCode ? (
          <div className="pointer-events-none absolute inset-0 -z-20" data-stage="view">
            <SandboxHost
              mode="actor"
              title={place.name}
              code={stage2dCode}
              width={1280}
              height={720}
              liveState={{
                pose: activePose,
                speaking: isSpeaking,
              }}
              className="size-full"
            />
          </div>
        ) : useFullThreeWorld ? (
          <div className="absolute inset-0 -z-20" data-stage="view">
            <LazyThreeStage
              stageVisual={stage3d}
              actors={blockyActors}
              getVoiceRmsLevel={getVoiceRmsLevel}
              transparent={false}
            />
          </div>
        ) : (
          <>
            {effectiveBackdrop && (
              <motion.div
                key={effectiveBackdrop}
                initial={{ opacity: 0, scale: 1.05 }}
                animate={{ opacity: 1, scale: cameraScale }}
                transition={{ duration: 0.55, ease: 'easeOut' }}
                className="@container-size absolute inset-0 -z-20"
                data-stage="view"
              >
                <PlacePicture
                  backdrop={effectiveBackdrop}
                  things={place.things}
                  className={`animate-drift transition-[filter] duration-normal motion-reduce:animate-none ${isOpening ? 'brightness-75' : ''}`}
                />
              </motion.div>
            )}
            {needsThree && (
              <div className="pointer-events-none absolute inset-0 -z-15" data-stage="view">
                <LazyThreeStage
                  stageVisual={undefined}
                  actors={blockyActors}
                  getVoiceRmsLevel={getVoiceRmsLevel}
                  transparent
                />
              </div>
            )}
          </>
        )}
        {effects === 'full' && <Air place={sound} mood={mood} />}
        <div
          className={
            isBrightStage
              ? 'absolute inset-x-0 bottom-0 -z-10 h-1/4 bg-gradient-to-t from-ink/55 via-ink/15 to-transparent'
              : 'absolute inset-x-0 bottom-0 -z-10 h-3/5 bg-gradient-to-t from-ink via-ink/70 to-transparent'
          }
        />
        <div
          className={
            isBrightStage
              ? 'absolute inset-x-0 top-0 -z-10 h-24 bg-gradient-to-b from-ink/45 to-transparent'
              : 'absolute inset-x-0 top-0 -z-10 h-40 bg-gradient-to-b from-ink/80 to-transparent'
          }
        />
        <MoodTint mood={mood} />
        {/* Under the words and the buttons, over everything else. */}
        <div
          data-stage="front"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-1 overflow-clip"
        />
        {effects === 'full' && strength > 0 && !isHeld && (
          <OwnEffects
            stage={stage}
            effects={turn.effects}
            line={line}
            run={line}
            lineMs={lineLength(line, isVoiced)}
          />
        )}
        {shadow && (
          <div
            data-front="true"
            className="pointer-events-none absolute inset-0 -z-10 flex items-end justify-center"
          >
            <img
              data-pose="neutral"
              src={assetUrl(shadow, 1024)}
              alt=""
              className="h-3/4 object-contain object-bottom opacity-0 brightness-0"
            />
          </div>
        )}
        {header}
        {/* The cast fills the room left above the panel, so faces are never covered. */}
        <div className="relative min-h-44 flex-1">
          {line?.stage?.show && !isHeld && <HeldUp key={beat} asset={line.stage.show} />}
          {!isOpening && (
            <div data-stage="view" className="absolute inset-0 -z-10">
              <SceneCast
                actors={present.flatMap(({ id, spot }) => {
                  const member = turn.cast.find((one) => one.id === id)
                  // Blocky 3D actors render inside the shared WebGL scene to avoid duplicate contexts
                  if (!member || member.visual?.kind === 'blocky-3d') return []
                  const pose = poses[id] ?? poseIn(speaker, id, who)
                  const isPlaced = moves?.some((move) => move.who === id) ?? false
                  const asset = posed(member.portrait, pose)
                  const visual = member.visual
                  const customRig =
                    visual?.kind === 'custom-2d'
                      ? turn.rigs?.find((rig) => rig.id === visual.rigId)
                      : undefined
                  return {
                    id,
                    name: member.name,
                    pose,
                    isPlaced,
                    spot,
                    asset,
                    ...(member.visual && { visual: member.visual }),
                    ...(customRig && { customRig }),
                  }
                })}
                speakerId={speaker?.who ?? null}
                isSpeaking={isSpeaking && speaker?.who === who}
                getVoiceRmsLevel={getVoiceRmsLevel}
                className="absolute inset-x-0 top-0 h-[calc(100%+3.5rem)] min-h-96 md:h-[calc(100dvh-5rem)]"
              />
            </div>
          )}
        </div>
        <StageMoments value={perform}>{children}</StageMoments>
      </main>
    </StoryThemeProvider>
  )
}

/** Laughing is catching, and nobody likes to stand next to an outburst. */
const LISTENS = { 'roast-laugh': 'roast-laugh', 'shocked-rage': 'facepalm-done' } as const

/** The face somebody makes at a line: their own, or what they think of the one who says it. */
function poseIn(speaker: SoloBeat | null, id: string, who: string | undefined) {
  const { pose = 'neutral' } = speaker ?? {}
  if (id === speaker?.who) return pose
  const isHearing = who !== undefined && who === speaker?.who
  return (isHearing && LISTENS[pose as keyof typeof LISTENS]) || 'neutral'
}

/** Whoever is about to speak first in the place being shown. */
function nextSpeaker({ beats, cast }: SoloTurnResponse, beat: number): AssetId | null {
  const { who } = beats.slice(beat + 1).find((next) => cast.some(({ id }) => id === next.who)) ?? {}
  const portrait = cast.find(({ id }) => id === who)?.portrait
  return portrait && hasAsset(portrait) ? portrait : null
}
