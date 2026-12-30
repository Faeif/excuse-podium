import type { sceneSoundOf } from '@ep/assets'
import type { StageMood } from '@ep/contracts'
import { memo } from 'react'

type Place = NonNullable<ReturnType<typeof sceneSoundOf>>

/**
 * Single-layer GPU-composited weather & atmospheric overlay (replaces 36 DOM <span> nodes with 1–2 GPU layers).
 * Guarantees <= 4 DOM elements across all weather moods so heavy scenes stay locked at 60fps on mobile.
 */
export const Air = memo(function Air({
  place,
  mood,
}: {
  place: Place | null
  mood?: StageMood | undefined
}) {
  const kind = airOf(place, mood)
  if (!kind) return null
  if (kind === 'rain') {
    return (
      <div
        aria-hidden="true"
        data-air="rain"
        className="pointer-events-none absolute inset-0 -z-10 overflow-clip opacity-45 motion-reduce:hidden"
        style={{
          backgroundImage:
            'repeating-linear-gradient(104deg, transparent 0 38px, var(--color-cream) 38px 39.5px, transparent 39.5px 96px)',
          backgroundSize: '180px 180px',
          willChange: 'transform',
        }}
      >
        <div className="size-full animate-rain opacity-65" />
      </div>
    )
  }
  if (kind === 'snow') {
    return (
      <div
        aria-hidden="true"
        data-air="snow"
        className="pointer-events-none absolute inset-0 -z-10 overflow-clip opacity-55 motion-reduce:hidden"
        style={{
          backgroundImage:
            'radial-gradient(2px 2px at 24px 32px, var(--color-cream), transparent), radial-gradient(2.5px 2.5px at 92px 84px, var(--color-cream), transparent), radial-gradient(1.5px 1.5px at 144px 48px, var(--color-cream), transparent)',
          backgroundSize: '180px 140px',
          willChange: 'transform',
        }}
      />
    )
  }
  if (kind === 'fog') {
    return (
      <div
        aria-hidden="true"
        data-air="fog"
        className="pointer-events-none absolute inset-0 -z-10 overflow-clip motion-reduce:hidden"
      >
        <span className="absolute inset-x-0 bottom-0 h-1/2 animate-fog bg-radial from-cream/20 to-transparent to-70%" />
      </div>
    )
  }
  return (
    <div
      aria-hidden="true"
      data-air="dust"
      className="pointer-events-none absolute inset-0 -z-10 overflow-clip opacity-35 motion-reduce:hidden"
      style={{
        backgroundImage:
          'radial-gradient(1.5px 1.5px at 36px 40px, var(--color-marquee), transparent), radial-gradient(1.5px 1.5px at 120px 110px, var(--color-cream), transparent)',
        backgroundSize: '160px 160px',
      }}
    />
  )
})

function airOf(
  place: Place | null,
  mood: StageMood | undefined,
): 'rain' | 'fog' | 'snow' | 'dust' | null {
  if (mood === 'rain' || mood === 'fog' || mood === 'snow') return mood
  if (mood === 'storm') return 'rain'
  if (!place || mood === 'clear') return null
  if (place.air === 'rain') return 'rain'
  if (place.theme === 'spooky') return 'fog'
  return place.theme === 'chill' || place.theme === 'romantic' ? 'dust' : null
}

const TINTS: Partial<Record<StageMood, string>> = {
  evening: 'bg-gradient-to-b from-drama/30 to-onair/30',
  night: 'bg-gradient-to-b from-ink/65 to-logic/30',
  dark: 'bg-ink/65',
  rain: 'bg-logic/20',
  fog: 'bg-cream/15',
  memory: 'bg-chaos/15',
  dawn: 'bg-gradient-to-b from-drama/20 via-chaos/15 to-marquee/25',
  snow: 'bg-cream/12',
  storm: 'bg-ink/50 motion-safe:animate-lightning',
  neon: 'bg-gradient-to-tr from-drama/35 via-transparent to-logic/35',
  alarm: 'bg-onair/35 motion-safe:animate-pulse',
  dream: 'bg-drama/18',
}

/** Turns the same picture into another time, weather or memory (zero backdrop-blur GPU stall). */
export const MoodTint = memo(function MoodTint({ mood }: { mood?: StageMood | undefined }) {
  const tint = mood && TINTS[mood]
  if (!tint) return null
  return (
    <div
      aria-hidden="true"
      data-mood={mood}
      className={`pointer-events-none absolute inset-0 -z-1 animate-arrive ${tint}`}
    />
  )
})
