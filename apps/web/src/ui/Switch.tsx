import type { ReactNode } from 'react'

interface SwitchProps {
  isOn: boolean
  onChange: (isOn: boolean) => void
  children: ReactNode
}

/** A setting that takes effect at once. Agreeing to something stays a tick box. */
export function Switch({ isOn, onChange, children }: SwitchProps) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
      <span className="min-w-0">{children}</span>
      <input
        type="checkbox"
        role="switch"
        checked={isOn}
        aria-checked={isOn}
        onChange={(event) => onChange(event.target.checked)}
        className="h-8 w-14 shrink-0 cursor-pointer appearance-none rounded-pill border-2 border-cream/30 bg-ink p-0.5 transition-colors before:flex before:size-6 before:items-center before:justify-center before:rounded-pill before:bg-cream-dim before:font-display before:text-caption before:font-black before:text-cream before:transition-transform before:content-[''] checked:border-marquee checked:bg-marquee checked:before:translate-x-6 checked:before:bg-ink checked:before:content-['✓'] focus-visible:outline-3 focus-visible:outline-cream motion-reduce:before:transition-none"
      />
    </label>
  )
}
