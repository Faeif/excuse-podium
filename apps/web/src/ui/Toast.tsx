import type { ReactNode } from 'react'

export type ToastTone = 'info' | 'saved' | 'onair' | 'marquee'

export interface ToastProps {
  tone?: ToastTone
  onDismiss?: () => void
  dismissLabel?: string
  children: ReactNode
  className?: string
}

const TONE_CLASS: Record<ToastTone, string> = {
  info: 'bg-ink-soft text-cream border-cream/30',
  saved: 'bg-saved text-ink border-ink',
  onair: 'bg-onair text-cream border-ink',
  marquee: 'bg-marquee text-ink border-ink',
}

export function Toast({
  tone = 'info',
  onDismiss,
  dismissLabel,
  children,
  className = '',
}: ToastProps) {
  const role = tone === 'onair' ? 'alert' : 'status'
  return (
    <div
      role={role}
      className={[
        'inline-flex items-center gap-3 rounded-pill border-3 px-4 py-2 font-display text-small font-semibold shadow-float',
        TONE_CLASS[tone],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <span>{children}</span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={dismissLabel}
          className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-pill hover:bg-ink/15 focus-visible:outline-4 focus-visible:outline-cream"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M18 6 6 18" />
            <path d="m6 6 12 12" />
          </svg>
        </button>
      )}
    </div>
  )
}
