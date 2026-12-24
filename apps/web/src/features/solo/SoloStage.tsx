import { type AssetId, assetSrcSet, assetUrl, hasAsset, sceneSoundOf } from '@ep/assets'
import { CAST_POSES, type SoloBeat, type SoloTurnResponse } from '@ep/contracts'
import { motion, useReducedMotion } from 'motion/react'
import { type ReactNode, useEffect, useMemo, useRef } from 'react'
import { preload } from 'react-dom'
import { useTranslation } from 'react-i18next'
import type { Cue } from '../../sfx/sfx.ts'
import { Air } from '../../stage/effects/Air.tsx'
import type { Direction } from '../../stage/effects/direct.ts'
import { useStageEffects } from '../../stage/effects/useStageEffects.ts'
import { SceneCast } from '../../stage/SceneCast.tsx'
import { usePreferences } from '../settings/preferencesStore.ts'
import { letterTimes } from './lineReveal.ts'

type Cast = SoloTurnResponse['cast']

/** Some characters are drawn once, others have a picture for every expression. */
function artFor(portrait: string, pose: string): string {
  const posed = portrait.replace(/\.neutral$/, `.${pose}`)
  return hasAsset(posed) ? posed : portrait
}

function usePreloadCast(cast: Cast) {
  useEffect(() => {
    for (const { portrait } of cast) {
      for (const art of new Set(CAST_POSES.map((pose) => artFor(portrait, pose)))) {
        if (hasAsset(art))
          preload(assetUrl(art, 1024), { as: 'image', imageSrcSet: assetSrcSet(art) })
      }
    }
  }, [cast])
}

/** Whoever spoke last keeps the spotlight while the narrator or the player talks. */
export function spotlight(beats: readonly SoloBeat[], beat: number, cast: Cast): SoloBeat | null {
  const isCast = ({ who }: SoloBeat) => cast.some(({ id }) => id === who)
  return beats.slice(0, beat + 1).findLast(isCast) ?? null
}

const STRENGTH = { full: 1, light: 0.45, off: 0 } as const
const SHORTEST_OPENING_MS = 3000

export function SoloStage({
  turn,
  beat,
  directions,
  header,
  isSpeaking,
  isVoiced,
  getVoiceRmsLevel,
  onCue,
  children,
}: {
  turn: SoloTurnResponse
  beat: number
  directions: readonly Direction[]
  isSpeaking: boolean
  /** The line is read out loud, so it takes its time. */
  isVoiced: boolean
  getVoiceRmsLevel: () => number
  onCue: (cue: Cue) => void
  header: ReactNode
  children: ReactNode
}) {
  usePreloadCast(turn.cast)
  const { t } = useTranslation('solo')
  const stage = useRef<HTMLElement>(null)
  const isCalm = useReducedMotion()
  const { effects, reducedMotion } = usePreferences()
  const line = turn.beats[beat]
  const { place, who } = line ?? (turn.beats.at(-1) as SoloBeat)
  const speaker = spotlight(turn.beats, beat, turn.cast)
  const direction = directions[beat]
  const isOpening = direction?.opening !== undefined
  const words = useMemo(
    () => ({
      label: t('crowd.label'),
      laughs: t('crowd.laughs', { returnObjects: true }) as string[],
      comments: t('crowd.comments', { returnObjects: true }) as string[],
    }),
    [t],
  )
  useStageEffects(stage, line, {
    direction,
    placeName: place.name,
    strength: isCalm || reducedMotion ? 0 : STRENGTH[effects],
    lineMs: Math.max(
      SHORTEST_OPENING_MS,
      letterTimes(line?.say ?? '', 'normal', isVoiced).at(-1) ?? 0,
    ),
    words,
    onCue,
  })
  const sound = sceneSoundOf(place.backdrop)
  const shadow = direction?.opening?.shots.includes('shade') && nextSpeaker(turn, beat)
  return (
    <main
      ref={stage}
      className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-ink text-cream"
    >
      {hasAsset(place.backdrop) && (
        <motion.div
          key={place.backdrop}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="@container-size absolute inset-0 -z-20"
          data-stage="view"
        >
          {/* As large as the whole picture needs to be to fill the screen, so shots can pan over it. */}
          <img
            data-stage="picture"
            src={assetUrl(place.backdrop as AssetId, 1536)}
            srcSet={assetSrcSet(place.backdrop as AssetId)}
            sizes="(orientation: portrait) 150vh, 100vw"
            alt=""
            className={`absolute top-1/2 left-1/2 h-[max(100cqh,66.67cqw)] w-[max(100cqw,150cqh)] max-w-none -translate-1/2 animate-drift object-cover transition-[filter] duration-normal motion-reduce:animate-none ${isOpening ? 'brightness-75' : ''}`}
          />
        </motion.div>
      )}
      {sound && effects === 'full' && <Air place={sound} />}
      <div className="absolute inset-x-0 bottom-0 -z-10 h-3/5 bg-gradient-to-t from-ink via-ink/70 to-transparent" />
      <div className="absolute inset-x-0 top-0 -z-10 h-40 bg-gradient-to-b from-ink/80 to-transparent" />
      {/* Under the words and the buttons, over everything else. */}
      <div
        data-stage="front"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-1 overflow-hidden"
      />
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
        {!isOpening && (
          <div data-stage="view" className="absolute inset-0 -z-10">
            <SceneCast
              actors={turn.cast.map(({ id, name, portrait }) => {
                const pose = (id === speaker?.who && speaker?.pose) || 'neutral'
                return { id, name, pose, asset: artFor(portrait, pose) }
              })}
              speakerId={speaker?.who ?? null}
              isSpeaking={isSpeaking && speaker?.who === who}
              getVoiceRmsLevel={getVoiceRmsLevel}
              className="absolute inset-x-0 top-0 h-full min-h-96 md:h-[calc(100dvh-5rem)]"
            />
          </div>
        )}
      </div>
      {children}
    </main>
  )
}

/** Whoever is about to speak first in the place being shown. */
function nextSpeaker({ beats, cast }: SoloTurnResponse, beat: number): AssetId | null {
  const { who } = beats.slice(beat + 1).find((next) => cast.some(({ id }) => id === next.who)) ?? {}
  const portrait = cast.find(({ id }) => id === who)?.portrait
  return portrait && hasAsset(portrait) ? portrait : null
}
