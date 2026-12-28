import type { HTMLAttributes, ReactNode } from 'react'

export type PillTone = 'marquee' | 'onair' | 'saved' | 'logic' | 'chaos' | 'drama' | 'ink' | 'cream'

export interface PillProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: PillTone
  children: ReactNode
}

const TONE_CLASS: Record<PillTone, string> = {
  marquee: 'border-ink bg-marquee text-ink',
  onair: 'border-ink bg-onair text-cream',
  saved: 'border-ink bg-saved text-ink',
  logic: 'border-ink bg-logic text-cream',
  chaos: 'border-ink bg-chaos text-ink',
  drama: 'border-ink bg-drama text-ink',
  ink: 'border-cream/30 bg-ink text-cream',
  cream: 'border-ink bg-cream text-ink',
}

export function Pill({ tone = 'ink', className = '', children, ...rest }: PillProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-pill border-2 px-3 py-1 font-display text-caption font-extrabold ${TONE_CLASS[tone]} ${className}`}
      {...rest}
    >
      {children}
    </span>
  )
}
