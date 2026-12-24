import type { sceneSoundOf } from '@ep/assets'

type Place = NonNullable<ReturnType<typeof sceneSoundOf>>

/** Rain, fog or dust in the light, matching what the place sounds like. */
export function Air({ place }: { place: Place }) {
  const kind = place.air === 'rain' ? 'rain' : place.theme === 'spooky' ? 'fog' : 'dust'
  if (kind === 'dust' && place.theme !== 'chill' && place.theme !== 'romantic') return null
  const { count, className } = LOOKS[kind]
  return (
    <div
      aria-hidden="true"
      data-air={kind}
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden motion-reduce:hidden"
    >
      {Array.from({ length: count }, (_, i) => {
        const key = `${kind}-${i}`
        return <span key={key} className={`absolute ${className}`} style={spread(kind, i)} />
      })}
    </div>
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
  dust: { count: 18, className: 'size-1.5 animate-mote rounded-pill bg-cream' },
} as const

/** Scattered by index, so that a redraw never moves what is already falling. */
function spread(kind: keyof typeof LOOKS, i: number) {
  if (kind === 'rain')
    return { left: `${(i * 37) % 115}%`, top: '-6rem', animationDelay: `${-i * 83}ms` }
  if (kind === 'fog')
    return { left: `${i * 28 - 35}%`, top: `${40 + (i % 2) * 18}%`, animationDelay: `${-i * 4}s` }
  return {
    left: `${(i * 41) % 100}%`,
    top: `${25 + ((i * 29) % 65)}%`,
    animationDelay: `${-i * 0.7}s`,
  }
}
