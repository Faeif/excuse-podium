import type { sceneSoundOf } from '@ep/assets'
import type { StageMood } from '@ep/contracts'

type Place = NonNullable<ReturnType<typeof sceneSoundOf>>

/** Rain, fog or dust in the light, matching what the place sounds like unless the story says so. */
export function Air({ place, mood }: { place: Place | null; mood?: StageMood | undefined }) {
  const kind = airOf(place, mood)
  if (!kind) return null
  const { count, className } = LOOKS[kind]
  return (
    <div
      aria-hidden="true"
      data-air={kind}
      className="pointer-events-none absolute inset-0 -z-10 overflow-clip motion-reduce:hidden"
    >
      {Array.from({ length: count }, (_, i) => {
        const key = `${kind}-${i}`
        return <span key={key} className={`absolute ${className}`} style={spread(kind, i)} />
      })}
    </div>
  )
}

function airOf(place: Place | null, mood: StageMood | undefined): keyof typeof LOOKS | null {
  if (mood === 'rain' || mood === 'fog' || mood === 'snow') return mood
  if (mood === 'storm') return 'rain'
  if (!place || mood === 'clear') return null
  if (place.air === 'rain') return 'rain'
  if (place.theme === 'spooky') return 'fog'
  return place.theme === 'chill' || place.theme === 'romantic' ? 'dust' : null
}

const TINTS: Partial<Record<StageMood, string>> = {
  evening: 'bg-gradient-to-b from-drama/35 to-onair/35 mix-blend-multiply',
  night: 'bg-gradient-to-b from-ink/80 to-logic/45 mix-blend-multiply',
  dark: 'bg-ink/75',
  rain: 'bg-logic/25 mix-blend-multiply',
  fog: 'bg-cream/15',
  memory: 'backdrop-grayscale-75 backdrop-sepia',
  dawn: 'bg-gradient-to-b from-drama/25 via-chaos/20 to-marquee/30 mix-blend-soft-light',
  snow: 'bg-cream/12',
  storm: 'bg-ink/55 motion-safe:animate-lightning',
  neon: 'bg-gradient-to-tr from-drama/50 via-transparent to-logic/50 mix-blend-color-dodge',
  alarm: 'bg-onair/45 mix-blend-multiply motion-safe:animate-pulse',
  dream:
    'bg-drama/15 backdrop-blur-sm [mask:radial-gradient(closest-side,transparent_55%,var(--color-ink))]',
}

/** Turns the same picture into another time, weather or memory. */
export function MoodTint({ mood }: { mood: StageMood | undefined }) {
  const tint = mood && TINTS[mood]
  if (!tint) return null
  return (
    <div
      aria-hidden="true"
      data-mood={mood}
      className={`pointer-events-none absolute inset-0 -z-1 animate-arrive ${tint}`}
    />
  )
}

const LOOKS = {
  rain: {
    count: 36,
    className: 'h-20 w-0.5 rotate-6 animate-rain bg-gradient-to-b from-transparent to-cream/60',
  },
  fog: {
    count: 4,
    className: 'h-1/2 w-full animate-fog bg-radial from-cream/25 to-transparent to-70%',
  },
  snow: { count: 34, className: 'size-2 animate-snow rounded-pill bg-cream/90' },
  dust: { count: 18, className: 'size-1.5 animate-mote rounded-pill bg-cream' },
} as const

/** Scattered by index, so that a redraw never moves what is already falling. */
function spread(kind: keyof typeof LOOKS, i: number) {
  if (kind === 'rain')
    return { left: `${(i * 37) % 115}%`, top: '-6rem', animationDelay: `${-i * 83}ms` }
  if (kind === 'snow')
    return {
      left: `${(i * 43) % 104}%`,
      top: '-3%',
      scale: 0.5 + ((i * 7) % 10) / 12,
      animationDelay: `${-i * 0.61}s`,
    }
  if (kind === 'fog')
    return { left: `${i * 28 - 35}%`, top: `${40 + (i % 2) * 18}%`, animationDelay: `${-i * 4}s` }
  return {
    left: `${(i * 41) % 100}%`,
    top: `${25 + ((i * 29) % 65)}%`,
    animationDelay: `${-i * 0.7}s`,
  }
}
