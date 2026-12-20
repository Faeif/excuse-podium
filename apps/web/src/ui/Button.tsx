import type { ButtonHTMLAttributes, ReactNode } from 'react'

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost'
export type ButtonSize = 'md' | 'lg'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  fullWidth?: boolean
  children: ReactNode
}

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary:
    'border-3 border-ink bg-marquee text-ink shadow-offset-onair hover:-translate-y-0.5 active:translate-x-press active:translate-y-press active:shadow-none',
  secondary:
    'border-2 border-cream bg-transparent text-cream hover:bg-cream/10 active:translate-y-press',
  danger:
    'border-3 border-ink bg-onair text-cream shadow-stage hover:-translate-y-0.5 active:translate-x-press active:translate-y-press active:shadow-none',
  ghost:
    'border-2 border-transparent bg-transparent text-cream-dim hover:bg-cream/10 hover:text-cream',
}

const SIZE_CLASS: Record<ButtonSize, string> = {
  md: 'min-h-11 min-w-11 px-5 py-2.5 text-label',
  lg: 'min-h-12 min-w-12 px-7 py-3 text-lead',
}

export function Button({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  type = 'button',
  className = '',
  children,
  ...rest
}: ButtonProps) {
  const classes = [
    'inline-flex cursor-pointer items-center justify-center gap-2 rounded-pill font-display font-semibold tracking-normal',
    'transition-[transform,box-shadow,background-color] duration-fast ease-pop motion-reduce:transition-none',
    'focus-visible:outline-4 focus-visible:outline-cream disabled:cursor-not-allowed disabled:opacity-50',
    VARIANT_CLASS[variant],
    SIZE_CLASS[size],
    fullWidth ? 'w-full' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <button type={type} className={classes} {...rest}>
      {children}
    </button>
  )
}
