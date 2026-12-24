import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'

interface SliderProps {
  label: string
  value: number
  min?: number
  max?: number
  step?: number
  /** What the value means to people, when that is not the number itself. */
  text?: string
  /** Which side of the handle is lit: the amount so far, or everything from here on. */
  lit?: 'below' | 'above'
  /** A text colour, which also paints the lit side. */
  tone?: string
  onChange: (value: number) => void
}

/** A number to drag, or to nudge with − and + when a finger is too big for it. */
export function Slider({
  label,
  value,
  min = 0,
  max = 100,
  step = 1,
  text = String(value),
  lit = 'below',
  tone = 'text-marquee',
  onChange,
}: SliderProps) {
  const at = { '--slider-at': `${((value - min) / (max - min)) * 100}%` } as CSSProperties
  return (
    <div className="flex min-w-0 flex-col">
      <div aria-hidden="true" className="flex justify-between gap-2 font-display font-bold">
        <span className="text-caption text-cream-dim">{label}</span>
        <span className="text-label text-cream tabular-nums">{text}</span>
      </div>
      <div className="flex items-center gap-1">
        <Nudge label={label} value={value} by={-step} limit={min} onChange={onChange} />
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-label={label}
          aria-valuetext={text}
          data-lit={lit}
          style={at}
          onChange={(event) => onChange(Number(event.target.value))}
          className={`slider min-w-0 flex-1 rounded-pill focus-visible:outline-3 focus-visible:outline-cream ${tone}`}
        />
        <Nudge label={label} value={value} by={step} limit={max} onChange={onChange} />
      </div>
    </div>
  )
}

interface NudgeProps {
  label: string
  value: number
  by: number
  limit: number
  onChange: (value: number) => void
}

function Nudge({ label, value, by, limit, onChange }: NudgeProps) {
  const { t } = useTranslation()
  return (
    <button
      type="button"
      aria-label={t(by < 0 ? 'common.less' : 'common.more', { label })}
      disabled={value === limit}
      onClick={() => onChange(by < 0 ? Math.max(limit, value + by) : Math.min(limit, value + by))}
      className="size-11 shrink-0 cursor-pointer rounded-md font-display text-title font-bold text-cream-dim hover:bg-ink hover:text-cream focus-visible:outline-3 focus-visible:outline-cream disabled:pointer-events-none disabled:opacity-30"
    >
      {by < 0 ? '−' : '+'}
    </button>
  )
}
