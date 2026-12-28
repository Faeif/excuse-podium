import type { ReactNode } from 'react'

interface ChoiceProps<T extends string | number> {
  label: string
  value: T | undefined
  options: readonly { value: T; label: string; picture?: ReactNode }[]
  onPick: (value: T) => void
}

/** A named row of options where exactly one is on. */
export function Choice<T extends string | number>({
  label,
  value,
  options,
  onPick,
}: ChoiceProps<T>) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 font-display text-caption font-bold text-cream-dim">{label}</legend>
      <div className="flex flex-wrap gap-1 rounded-md bg-ink p-1">
        {options.map((option) => {
          const isOn = option.value === value
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={isOn}
              onClick={() => onPick(option.value)}
              className="relative flex min-h-11 min-w-11 flex-auto cursor-pointer items-center justify-center gap-1.5 rounded-sm px-2 font-display text-caption font-bold text-cream-dim transition-colors hover:bg-ink-soft hover:text-cream focus-visible:outline-3 focus-visible:outline-cream aria-pressed:bg-marquee aria-pressed:text-ink"
            >
              {option.picture}
              {option.label}
              {isOn && <Tick className="absolute -top-1 -right-1" />}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

/** Marks what is chosen, so that colour is never the only sign. */
export function Tick({ className = '' }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`flex size-4 items-center justify-center rounded-pill border border-marquee bg-ink text-micro text-marquee ${className}`}
    >
      ✓
    </span>
  )
}
