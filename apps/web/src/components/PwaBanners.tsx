import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'wouter'
import {
  applyAppUpdate,
  type IncomingPushMessage,
  isSilentGameplayRoute,
  onAppUpdateReady,
  onIncomingPushMessage,
} from '../lib/pwa.ts'
import { Button } from '../ui/Button.tsx'

export function PwaBanners() {
  const [location, navigate] = useLocation()
  const { t } = useTranslation('notifications')
  const [updateReady, setUpdateReady] = useState(false)
  const [updateDismissed, setUpdateDismissed] = useState(false)
  const [toast, setToast] = useState<IncomingPushMessage | null>(null)

  const silent = isSilentGameplayRoute(location)

  useEffect(() => onAppUpdateReady(setUpdateReady), [])

  useEffect(() => {
    let timer: number | undefined
    const off = onIncomingPushMessage((msg) => {
      // Remain 100% silent on active gameplay, recording, and host projector routes.
      if (isSilentGameplayRoute(window.location.pathname)) return
      setToast(msg)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setToast(null), 6500)
    })
    return () => {
      off()
      window.clearTimeout(timer)
    }
  }, [])

  if (silent) return null

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-20 z-40 mx-auto flex max-w-md flex-col gap-2 px-4 md:bottom-6"
    >
      {toast && (
        <div className="pointer-events-auto flex items-center justify-between gap-3 rounded-card border-2 border-marquee bg-ink-soft p-4 shadow-float">
          <div className="min-w-0">
            <p className="truncate font-display text-label font-extrabold text-cream">
              {toast.title}
            </p>
            {toast.body && <p className="line-clamp-2 text-small text-cream-dim">{toast.body}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              variant="primary"
              onClick={() => {
                const target = toast.url
                setToast(null)
                navigate(target)
              }}
            >
              {t('toast.open')}
            </Button>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label={t('toast.close')}
              className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-pill text-caption font-bold text-cream-dim hover:text-cream"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {updateReady && !updateDismissed && (
        <div className="pointer-events-auto flex items-center justify-between gap-3 rounded-card border-2 border-saved bg-ink-soft p-3.5 shadow-float">
          <p className="font-display text-label font-bold text-cream">{t('update.ready')}</p>
          <div className="flex shrink-0 items-center gap-2">
            <Button variant="primary" onClick={applyAppUpdate}>
              {t('update.action')}
            </Button>
            <button
              type="button"
              onClick={() => setUpdateDismissed(true)}
              className="inline-flex min-h-11 cursor-pointer items-center px-2 font-display text-caption font-bold text-cream-dim hover:text-cream"
            >
              {t('update.dismiss')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
