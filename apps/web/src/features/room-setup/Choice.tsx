const OPTION =
  'min-h-11 cursor-pointer rounded-sm px-3 font-display text-label font-bold text-cream-dim hover:text-cream focus-visible:outline-3 focus-visible:outline-cream aria-pressed:bg-marquee aria-pressed:text-ink'

/** A named row of buttons where one is on. */
export function Choice<T extends string | number>({
  label,
  options,
  value,
  onPick,
}: {
  label: string
  options: readonly { value: T; label: string }[]
  value: T
  onPick: (value: T) => void
}) {
  return (
    <fieldset className="flex flex-wrap items-center justify-between gap-2">
      <legend className="sr-only">{label}</legend>
      <span aria-hidden="true" className="font-display text-label font-bold">
        {label}
      </span>
      <div className="flex flex-wrap gap-1 rounded-md bg-ink p-1">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={option.value === value}
            onClick={() => onPick(option.value)}
            className={OPTION}
          >
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  )
}
