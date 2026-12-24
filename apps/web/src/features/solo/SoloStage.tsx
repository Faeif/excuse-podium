import { type AssetId, assetSrcSet, assetUrl, hasAsset } from '@ep/assets'
import { CAST_POSES, type SoloBeat, type SoloTurnResponse } from '@ep/contracts'
import { motion } from 'motion/react'
import { type ReactNode, useEffect } from 'react'
import { preload } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { SceneCast } from '../../stage/SceneCast.tsx'
import { Pill, type PillTone } from '../../ui/Pill.tsx'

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

export function SoloStage({
  turn,
  beat,
  header,
  isSpeaking,
  getVoiceRmsLevel,
  children,
}: {
  turn: SoloTurnResponse
  beat: number
  isSpeaking: boolean
  getVoiceRmsLevel: () => number
  header: ReactNode
  children: ReactNode
}) {
  usePreloadCast(turn.cast)
  const { place, who } = turn.beats[beat] ?? (turn.beats.at(-1) as SoloBeat)
  const speaker = spotlight(turn.beats, beat, turn.cast)
  const opensScene = who === undefined && turn.beats[beat - 1]?.place.name !== place.name
  return (
    <main className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-ink text-cream">
      {hasAsset(place.backdrop) && (
        <motion.div
          key={place.backdrop}
          initial={{ opacity: 0, scale: 1.06 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
          className={`absolute inset-0 -z-20 transition-[filter] duration-normal ${opensScene ? 'brightness-50' : ''}`}
        >
          <img
            src={assetUrl(place.backdrop as AssetId, 1536)}
            srcSet={assetSrcSet(place.backdrop as AssetId)}
            sizes="100vw"
            alt=""
            className="size-full animate-drift object-cover motion-reduce:animate-none"
          />
        </motion.div>
      )}
      <div className="absolute inset-x-0 bottom-0 -z-10 h-3/5 bg-gradient-to-t from-ink via-ink/70 to-transparent" />
      <div className="absolute inset-x-0 top-0 -z-10 h-40 bg-gradient-to-b from-ink/80 to-transparent" />
      {header}
      {/* The cast fills the room left above the panel, so faces are never covered. */}
      <div className="relative min-h-44 flex-1">
        {!opensScene && (
          <SceneCast
            actors={turn.cast.map(({ id, name, portrait }) => {
              const pose = (id === speaker?.who && speaker?.pose) || 'neutral'
              return { id, name, pose, asset: artFor(portrait, pose) }
            })}
            speakerId={speaker?.who ?? null}
            isSpeaking={isSpeaking && speaker?.who === who}
            getVoiceRmsLevel={getVoiceRmsLevel}
            className="absolute inset-x-0 top-0 -z-10 h-full min-h-96 md:h-[calc(100dvh-5rem)]"
          />
        )}
      </div>
      {children}
    </main>
  )
}

const NAME_TONES: readonly PillTone[] = ['drama', 'logic', 'chaos', 'saved']

/** The line being said, under what the player said to bring it on. */
export function SoloLine({
  turn,
  beat: at,
  words,
  shown,
}: {
  turn: SoloTurnResponse
  beat: number
  words: string
  /** The start of `words` that has come up so far. */
  shown: string
}) {
  const beat = turn.beats[at] as SoloBeat
  const before = turn.beats[at - 1]
  const asked = before?.who === 'you' ? before.say : null
  const index = turn.cast.findIndex(({ id }) => id === beat.who)
  if (index < 0) {
    return (
      <div className="flex w-full max-w-3xl flex-col gap-2 rounded-card bg-ink/80 p-4">
        {asked && <Asked text={asked} className="text-marquee" />}
        <p className="text-lead text-cream md:text-title">
          <Script text={words} shown={shown.length} />
        </p>
      </div>
    )
  }
  return (
    <Bubble>
      {asked && <Asked text={asked} className="text-ink/70" />}
      <Pill tone={NAME_TONES[index % NAME_TONES.length]}>{turn.cast[index]?.name}</Pill>
      <p className="font-display text-lead font-bold md:text-title">
        “<Script text={words} shown={shown.length} />”
      </p>
    </Bubble>
  )
}

/** Stories mark stage directions with asterisks. The rest of the line holds its place unseen. */
function Script({ text, shown }: { text: string; shown: number }) {
  let start = 0
  return text.split('*').map((part, index) => {
    const seen = Math.max(0, shown - start)
    const key = start
    start += part.length + 1
    const Tag = index % 2 ? 'em' : 'span'
    return (
      <Tag key={key}>
        {part.slice(0, seen)}
        <span className="opacity-0">{part.slice(seen)}</span>
      </Tag>
    )
  })
}

function Asked({ text, className }: { text: string; className: string }) {
  const { t } = useTranslation('solo')
  return (
    <p className={`line-clamp-2 text-small ${className}`}>
      <strong className="font-display">{t('you')}</strong> {text}
    </p>
  )
}

function Bubble({ children }: { children: ReactNode }) {
  return (
    <motion.div
      initial={{ y: 16, scale: 0.96, opacity: 0 }}
      animate={{ y: 0, scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 420, damping: 26 }}
      className="flex w-full max-w-3xl flex-col items-start gap-2 rounded-card border-3 border-ink bg-cream p-4 text-ink shadow-stage"
    >
      {children}
    </motion.div>
  )
}
