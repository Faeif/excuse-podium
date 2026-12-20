import { useTranslation } from 'react-i18next'

export type ToastTone = 'info' | 'success' | 'error'

export interface ToastProps {
  message: string | null
  tone?: ToastTone
  onDismiss?: () => void
}

const TONE_CLASS: Record<ToastTone, string> = {
  info: 'border-marquee bg-ink-soft text-cream',
  success: 'border-ink bg-saved text-ink',
  error: 'border-ink bg-onair text-cream',
}

export function Toast({ message, tone = 'info', onDismiss }: ToastProps) {
  const { t } = useTranslation()
  if (!message) return null
  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-pill border-3 px-5 py-2.5 font-display text-label font-bold shadow-stage ${TONE_CLASS[tone]}`}
    >
      <span>{message}</span>
      {onDismiss && (
        <button
          type="button"
          aria-label={t('common.dismissToast')}
          onClick={onDismiss}
          className="cursor-pointer font-extrabold opacity-80 hover:opacity-100"
        >
          ✕
        </button>
      )}
    </div>
  )
}
