export type MeterTone = 'logic' | 'chaos' | 'drama' | 'saved' | 'marquee' | 'onair'

export interface MeterProps {
  value: number
  max?: number
  tone?: MeterTone
  label?: string
  valueText?: string
  className?: string
}

const FILL_CLASS: Record<MeterTone, string> = {
  logic: 'bg-logic',
  chaos: 'bg-chaos',
  drama: 'bg-drama',
  saved: 'bg-saved',
  marquee: 'bg-marquee',
  onair: 'bg-onair',
}

export function clampPercent(value: number, max = 100): number {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return 0
  return Math.max(0, Math.min(100, (value / max) * 100))
}

export function Meter({
  value,
  max = 100,
  tone = 'logic',
  label,
  valueText,
  className = '',
}: MeterProps) {
  const pct = clampPercent(value, max)
  const clampedValue = Number.isFinite(value) ? Math.max(0, Math.min(max, value)) : 0

  return (
    <div className={['flex flex-col gap-1', className].filter(Boolean).join(' ')}>
      {(label || valueText) && (
        <div className="flex items-baseline justify-between gap-2 font-display text-small font-semibold">
          {label && <span className="text-cream">{label}</span>}
          {valueText && <span className="font-mono tabular-nums text-cream-dim">{valueText}</span>}
        </div>
      )}
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={clampedValue}
        className="h-3.5 w-full overflow-hidden rounded-pill border-2 border-ink bg-ink"
      >
        <div
          className={[
            'h-full rounded-pill transition-[width] duration-normal ease-pop motion-reduce:transition-none',
            FILL_CLASS[tone],
          ].join(' ')}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}
