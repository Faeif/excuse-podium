import type { HTMLAttributes, ReactNode } from 'react'

export type CardVariant = 'surface' | 'stage' | 'paper'

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant
  children: ReactNode
}

const VARIANT_CLASS: Record<CardVariant, string> = {
  surface: 'rounded-card border-2 border-ink-soft bg-ink-soft/90 text-cream',
  stage:
    'rounded-card border-3 border-ink bg-ink-soft text-cream shadow-stage ring-2 ring-cream/10',
  paper: 'rounded-card border-3 border-ink bg-paper text-ink shadow-stage',
}

export function Card({ variant = 'surface', className = '', children, ...rest }: CardProps) {
  return (
    <div className={`p-4 ${VARIANT_CLASS[variant]} ${className}`} {...rest}>
      {children}
    </div>
  )
}
