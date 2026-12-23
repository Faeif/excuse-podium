import type { ReactNode } from 'react'

export function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the control is always the child
    <label className="flex min-w-0 flex-col gap-1">
      <span className="font-display text-caption font-bold text-cream-dim">{label}</span>
      {children}
    </label>
  )
}

export function PanelHeading({ children }: { children: ReactNode }) {
  return <h2 className="font-display text-title font-black text-cream italic">{children}</h2>
}

interface ChoiceProps<T extends string> {
  label: string
  value: T | undefined
  options: readonly { value: T; text: string }[]
  onPick: (value: T) => void
}

/** A row of options where exactly one is on. */
export function Choice<T extends string>({ label, value, options, onPick }: ChoiceProps<T>) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 font-display text-caption font-bold text-cream-dim">{label}</legend>
      <div className="flex gap-1 rounded-md bg-ink p-1">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={option.value === value}
            onClick={() => onPick(option.value)}
            className="min-h-10 min-w-0 flex-1 cursor-pointer rounded-sm px-1 font-display text-caption font-bold text-cream-dim transition-colors hover:text-cream focus-visible:outline-3 focus-visible:outline-cream aria-pressed:bg-marquee aria-pressed:text-ink"
          >
            {option.text}
          </button>
        ))}
      </div>
    </fieldset>
  )
}
