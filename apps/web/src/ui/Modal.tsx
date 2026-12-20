import { type ReactNode, useEffect } from 'react'

export interface ModalProps {
  open: boolean
  onClose?: () => void
  title?: string
  closeLabel?: string
  children: ReactNode
  className?: string
}

export function Modal({ open, onClose, title, closeLabel, children, className = '' }: ModalProps) {
  useEffect(() => {
    if (!open || !onClose) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {onClose ? (
        <button
          type="button"
          tabIndex={-1}
          aria-label={closeLabel}
          onClick={onClose}
          className="fixed inset-0 bg-ink/80"
        />
      ) : (
        <div className="fixed inset-0 bg-ink/80" aria-hidden="true" />
      )}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={[
          'relative z-10 w-full max-w-md rounded-card border-3 border-cream/20 bg-ink-soft p-5 text-cream shadow-float',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {(title || onClose) && (
          <div className="mb-3 flex items-center justify-between gap-3">
            {title && <h2 className="font-display text-title font-semibold text-cream">{title}</h2>}
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label={closeLabel}
                className="ml-auto inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-pill border-2 border-cream/30 text-cream hover:bg-cream/10 focus-visible:outline-4 focus-visible:outline-marquee"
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
        )}
        {children}
      </div>
    </div>
  )
}
