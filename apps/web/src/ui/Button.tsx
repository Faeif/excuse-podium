import type { ButtonHTMLAttributes, ReactNode } from 'react'

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'saved' | 'ghost' | 'image'
export type ButtonSize = 'sm' | 'md' | 'lg' | 'tile'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  children: ReactNode
}

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  image:
    'min-h-11 min-w-11 overflow-hidden rounded-md border-2 border-ink-soft opacity-75 aria-pressed:border-marquee aria-pressed:opacity-100 hover:opacity-100',
  primary: 'border-3 border-ink bg-marquee text-ink shadow-offset-onair',
  secondary: 'border-2 border-cream/30 bg-ink-soft text-cream hover:border-marquee',
  danger: 'border-3 border-ink bg-onair text-cream shadow-offset-marquee',
  saved: 'border-3 border-ink bg-saved text-ink shadow-offset-marquee',
  ghost: 'border-2 border-transparent bg-transparent text-cream-dim hover:text-cream',
}

const SIZE_CLASS: Record<ButtonSize, string> = {
  tile: 'rounded-card min-h-11 px-2 py-2 text-caption',
  sm: 'rounded-pill min-h-11 px-3 py-1.5 text-caption',
  md: 'rounded-pill min-h-11 px-5 py-2 text-label',
  lg: 'rounded-pill min-h-12 px-6 py-3 text-lead',
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex cursor-pointer items-center justify-center gap-2 font-display font-extrabold transition-[transform,box-shadow,colors] duration-fast ease-pop motion-reduce:transition-none hover:-translate-y-0.5 focus-visible:outline-4 focus-visible:outline-cream active:translate-x-press active:translate-y-press active:shadow-none disabled:pointer-events-none disabled:opacity-50 ${VARIANT_CLASS[variant]} ${variant === 'image' ? '' : SIZE_CLASS[size]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  )
}
