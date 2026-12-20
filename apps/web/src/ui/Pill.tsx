import type { HTMLAttributes, ReactNode } from 'react'

export type PillTone = 'marquee' | 'onair' | 'saved' | 'logic' | 'chaos' | 'drama' | 'cream' | 'ink'

export interface PillProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: PillTone
  children: ReactNode
}

const TONE_CLASS: Record<PillTone, string> = {
  marquee: 'bg-marquee text-ink',
  onair: 'bg-onair text-cream',
  saved: 'bg-saved text-ink',
  logic: 'bg-logic text-cream',
  chaos: 'bg-chaos text-ink',
  drama: 'bg-drama text-cream',
  cream: 'bg-cream text-ink',
  ink: 'bg-ink-soft text-cream',
}

export function Pill({ tone = 'cream', className = '', children, ...rest }: PillProps) {
  const classes = [
    'inline-flex items-center gap-1.5 rounded-pill border-2 border-ink px-3 py-1 font-display text-caption font-semibold',
    TONE_CLASS[tone],
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <span className={classes} {...rest}>
      {children}
    </span>
  )
}
