import type { ComponentProps } from 'react'

const field =
  'min-h-11 min-w-0 w-full rounded-md border-2 border-cream/20 bg-ink px-3 py-2 font-body text-body text-cream placeholder:text-cream-dim focus-visible:outline-3 focus-visible:outline-marquee disabled:opacity-50'

export function Input({ className = '', type, ...props }: ComponentProps<'input'>) {
  const styles = type === 'checkbox' ? 'size-6 shrink-0 accent-saved' : field
  return <input type={type} className={`${styles} ${className}`} {...props} />
}

export function TextArea({ className = '', ...props }: ComponentProps<'textarea'>) {
  return <textarea className={`${field} ${className}`} {...props} />
}

export function Select({ className = '', ...props }: ComponentProps<'select'>) {
  return <select className={`${field} ${className}`} {...props} />
}
