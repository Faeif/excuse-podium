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
