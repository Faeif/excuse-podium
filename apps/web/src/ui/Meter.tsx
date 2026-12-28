export type MeterTone = 'marquee' | 'saved' | 'onair' | 'logic' | 'chaos' | 'drama'

export interface MeterProps {
  label: string
  value: number
  min?: number
  max?: number
  tone?: MeterTone
  showValue?: boolean
  className?: string
}

const FILL_CLASS: Record<MeterTone, string> = {
  marquee: 'bg-marquee',
  saved: 'bg-saved',
  onair: 'bg-onair',
  logic: 'bg-logic',
  chaos: 'bg-chaos',
  drama: 'bg-drama',
}

export function Meter({
  label,
  value,
  min = 0,
  max = 100,
  tone = 'marquee',
  showValue = true,
  className = '',
}: MeterProps) {
  const span = max - min
  const pct = span > 0 ? Math.max(0, Math.min(100, Math.round(((value - min) / span) * 100))) : 0

  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-caption font-bold text-cream">{label}</span>
        {showValue && (
          <span className="font-display text-caption font-extrabold tabular-nums text-marquee">
            {Math.round(value)}/{max}
          </span>
        )}
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={Math.round(value)}
        className="h-2.5 w-full overflow-hidden rounded-pill border-2 border-ink bg-ink"
      >
        <div
          className={`h-full transition-all duration-normal motion-reduce:transition-none ${FILL_CLASS[tone]}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}
