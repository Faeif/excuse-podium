import type { ButtonHTMLAttributes, ReactNode } from 'react'

export type ButtonVariant =
  'primary' | 'secondary' | 'danger' | 'saved' | 'ghost' | 'image' | 'clean' | 'cleanSecondary'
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
  clean:
    'rounded-md border border-marquee/30 bg-marquee text-ink font-bold hover:brightness-105 disabled:border-cream/10 disabled:bg-cream/10 disabled:text-cream/45 disabled:opacity-100',
  cleanSecondary:
    'rounded-md border border-cream/15 bg-cream/5 text-cream font-bold hover:border-cream/30 hover:bg-cream/10',
}

const SIZE_CLASS: Record<ButtonSize, string> = {
  tile: 'rounded-card min-h-11 px-2 py-2 text-caption',
  sm: 'rounded-pill min-h-11 px-3 py-1.5 text-caption',
  md: 'rounded-pill min-h-11 px-5 py-2 text-label',
  lg: 'rounded-pill min-h-12 px-6 py-3 text-lead',
}

const BASE_CLASS =
  'inline-flex cursor-pointer items-center justify-center gap-2 text-center font-display font-extrabold transition-[translate,scale,box-shadow,background-color,border-color,color] duration-fast ease-pop hover:-translate-y-0.5 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-cream active:translate-x-press active:translate-y-press active:scale-97 active:shadow-none motion-reduce:translate-none motion-reduce:scale-none motion-reduce:transition-none disabled:pointer-events-none disabled:opacity-50'

/** Same look for navigation, so links never have to wrap a nested `<button>`. */
export function buttonClass(variant: ButtonVariant = 'primary', size: ButtonSize = 'md') {
  return `${BASE_CLASS} ${variant === 'image' ? '' : SIZE_CLASS[size]} ${VARIANT_CLASS[variant]}`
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
    <button type={type} className={`${buttonClass(variant, size)} ${className}`} {...rest}>
      {children}
    </button>
  )
}
