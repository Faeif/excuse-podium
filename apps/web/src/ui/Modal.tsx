import { type ReactNode, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

export interface ModalProps {
  open: boolean
  title: string
  onClose: () => void
  isWide?: boolean
  children: ReactNode
}

export function Modal({ open, title, onClose, isWide = false, children }: ModalProps) {
  const { t } = useTranslation()

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null

  // On the page itself, or whatever floats beside the opener would float over the dialog too.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/75 p-4">
      <button
        type="button"
        aria-label={t('common.closeDialog')}
        onClick={onClose}
        className="fixed inset-0 cursor-default bg-transparent"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`relative z-10 flex max-h-full w-full ${isWide ? 'max-w-3xl' : 'max-w-md'} flex-col gap-4 overflow-y-auto rounded-card border-3 border-ink bg-ink-soft p-5 text-cream shadow-stage`}
      >
        <header className="flex items-center justify-between gap-2">
          <h2 className="font-display text-title font-extrabold text-marquee">{title}</h2>
          <button
            type="button"
            aria-label={t('common.close')}
            onClick={onClose}
            className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-pill border-2 border-cream/30 bg-ink font-display text-label font-bold text-cream hover:border-marquee"
          >
            ✕
          </button>
        </header>
        <div>{children}</div>
      </div>
    </div>,
    document.body,
  )
}
