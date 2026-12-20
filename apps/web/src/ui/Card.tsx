import type { HTMLAttributes, ReactNode } from 'react'

export type CardTone =
  'cream' | 'ink' | 'ink-soft' | 'marquee' | 'onair' | 'logic' | 'chaos' | 'drama' | 'saved'

export type CardShadow =
  'stage' | 'onair' | 'marquee' | 'logic' | 'chaos' | 'drama' | 'saved' | 'none'

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  tone?: CardTone
  shadow?: CardShadow
  padded?: boolean
  children: ReactNode
}

const TONE_CLASS: Record<CardTone, string> = {
  cream: 'bg-cream text-ink',
  ink: 'bg-ink text-cream',
  'ink-soft': 'bg-ink-soft text-cream',
  marquee: 'bg-marquee text-ink',
  onair: 'bg-onair text-cream',
  logic: 'bg-logic text-cream',
  chaos: 'bg-chaos text-ink',
  drama: 'bg-drama text-cream',
  saved: 'bg-saved text-ink',
}

const SHADOW_CLASS: Record<CardShadow, string> = {
  stage: 'shadow-stage',
  onair: 'shadow-offset-onair',
  marquee: 'shadow-offset-marquee',
  logic: 'shadow-offset-logic',
  chaos: 'shadow-offset-chaos',
  drama: 'shadow-offset-drama',
  saved: 'shadow-offset-saved',
  none: '',
}

export function Card({
  tone = 'ink-soft',
  shadow = 'stage',
  padded = true,
  className = '',
  children,
  ...rest
}: CardProps) {
  const classes = [
    'rounded-card border-3 border-ink',
    TONE_CLASS[tone],
    SHADOW_CLASS[shadow],
    padded ? 'p-4' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className={classes} {...rest}>
      {children}
    </div>
  )
}
