export interface AudioLevelMeterProps {
  /** Normalized microphone amplitude (`0..1`). */
  level: number
  /** Switches bars to warning ON-AIR red when time is running low. */
  urgent?: boolean
  className?: string
}

const BAR_WEIGHTS = [0.45, 0.8, 1, 0.72, 0.5] as const

/** Compact 5-bar live studio microphone level equalizer driven by capture RMS level. */
export function AudioLevelMeter({ level, urgent = false, className = '' }: AudioLevelMeterProps) {
  return (
    <div
      aria-hidden="true"
      className={`flex h-10 items-end gap-1 rounded-md border-2 border-cream/15 bg-ink-soft px-2.5 py-2 ${className}`}
    >
      {BAR_WEIGHTS.map((weight, idx) => {
        const dynamic = Math.max(0.24, Math.min(1, level * 2.2 * weight + 0.18))
        return (
          <span
            key={weight}
            style={{ transform: `scaleY(${dynamic})` }}
            className={`h-full w-1.5 origin-bottom rounded-pill transition-transform duration-fast motion-reduce:transition-none ${
              urgent ? 'bg-onair' : idx % 2 === 0 ? 'bg-marquee' : 'bg-saved'
            }`}
          />
        )
      })}
    </div>
  )
}
