import type { ComponentProps } from 'react'

export type FieldTone = 'dark' | 'paper'

const BASE_FIELD =
  'min-h-11 min-w-0 w-full rounded-md px-3 py-2 font-body text-body focus-visible:outline-3 focus-visible:outline-marquee disabled:opacity-50'

const TONE_CLASS: Record<FieldTone, string> = {
  dark: 'border-2 border-cream/20 bg-ink text-cream placeholder:text-cream-dim',
  paper:
    'border-3 border-ink bg-paper font-semibold text-ink shadow-note placeholder:text-muted-on-cream',
}

export interface InputProps extends ComponentProps<'input'> {
  tone?: FieldTone
}

export interface TextAreaProps extends ComponentProps<'textarea'> {
  tone?: FieldTone
}

export function Input({ className = '', type, tone = 'dark', ...props }: InputProps) {
  const styles =
    type === 'checkbox' ? 'size-6 shrink-0 accent-saved' : `${BASE_FIELD} ${TONE_CLASS[tone]}`
  return <input type={type} className={`${styles} ${className}`} {...props} />
}

export function TextArea({ className = '', tone = 'dark', ...props }: TextAreaProps) {
  return <textarea className={`${BASE_FIELD} ${TONE_CLASS[tone]} ${className}`} {...props} />
}
