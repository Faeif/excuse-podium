import { Tick } from '../../ui/Choice.tsx'

interface ToggleRowProps<T extends string> {
  label: string
  /** Something above it already says so. */
  isLabelHidden?: boolean
  hint?: string
  options: readonly { value: T; label: string }[]
  on: readonly T[]
  /** No more can be added. */
  isFull: boolean
  /** They play one after another, so each shows its place. */
  isOrdered?: boolean
  onToggle: (value: T) => void
}

/** A named row of options where any number can be on. */
export function ToggleRow<T extends string>({
  label,
  isLabelHidden = false,
  hint,
  options,
  on,
  isFull,
  isOrdered = false,
  onToggle,
}: ToggleRowProps<T>) {
  return (
    <fieldset className="min-w-0">
      <legend
        className={
          isLabelHidden ? 'sr-only' : 'mb-1 font-display text-caption font-bold text-cream-dim'
        }
      >
        {label}
      </legend>
      {hint && <p className="mb-2 text-small text-cream-dim">{hint}</p>}
      <div className="flex flex-wrap gap-1.5">
        {options.map(({ value, label }) => {
          const place = on.indexOf(value)
          const isOn = place >= 0
          return (
            <button
              key={value}
              type="button"
              aria-pressed={isOn}
              disabled={isFull && !isOn}
              onClick={() => onToggle(value)}
              className="relative min-h-11 cursor-pointer rounded-md border-2 border-cream/15 bg-ink-soft px-3 font-display text-caption font-bold text-cream transition-colors hover:border-cream/50 focus-visible:outline-3 focus-visible:outline-cream disabled:pointer-events-none disabled:opacity-35 aria-pressed:border-marquee aria-pressed:text-marquee"
            >
              {label}
              {isOn &&
                (isOrdered ? (
                  <span className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-pill bg-marquee text-micro text-ink">
                    {place + 1}
                  </span>
                ) : (
                  <Tick className="absolute -top-1 -right-1" />
                ))}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}
