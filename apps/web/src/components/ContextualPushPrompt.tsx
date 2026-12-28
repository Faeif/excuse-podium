import { normalizeLocale } from '@ep/i18n'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSession } from '../lib/auth-client.ts'
import {
  fetchPushStatus,
  getNotificationPermission,
  isIosBrowser,
  isPushSupported,
  isStandaloneDisplay,
  subscribeDevicePush,
} from '../lib/pwa.ts'
import { Button } from '../ui/Button.tsx'

type ContextKind = 'voice' | 'challenge' | 'review'

const DISMISS_KEY_PREFIX = 'ep.pushPrompt.dismissed.'

function wasDismissed(kind: ContextKind): boolean {
  try {
    return window.localStorage.getItem(`${DISMISS_KEY_PREFIX}${kind}`) === '1'
  } catch {
    return false
  }
}

function markDismissed(kind: ContextKind): void {
  try {
    window.localStorage.setItem(`${DISMISS_KEY_PREFIX}${kind}`, '1')
  } catch {
    // Ignore storage quota / private mode errors
  }
}

/**
 * Non-intrusive inline opt-in bar shown ONLY at high-value moments (voice clone, challenge share, review submit).
 * Automatically hides if unconfigured, already subscribed, denied, unsupported, or dismissed.
 */
export function ContextualPushPrompt({ kind }: { kind: ContextKind }) {
  const { t, i18n } = useTranslation('notifications')
  const { data: session } = useSession()
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!session?.user) return
    if (!isPushSupported()) return
    if (isIosBrowser() && !isStandaloneDisplay()) return
    if (getNotificationPermission() === 'denied') return
    if (wasDismissed(kind)) return

    let active = true
    void fetchPushStatus().then((status) => {
      if (active && status?.enabled && !status.subscribed) {
        setVisible(true)
      }
    })
    return () => {
      active = false
    }
  }, [kind, session?.user])

  if (!visible) return null

  const locale = normalizeLocale(i18n.resolvedLanguage ?? i18n.language)

  async function handleEnable() {
    setBusy(true)
    try {
      await subscribeDevicePush(locale)
      setVisible(false)
    } catch {
      markDismissed(kind)
      setVisible(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border-2 border-marquee/60 bg-ink p-4">
      <p className="font-display text-label font-bold text-cream">{t(`prompt.${kind}`)}</p>
      <div className="flex items-center gap-2">
        <Button variant="primary" disabled={busy} onClick={() => void handleEnable()}>
          {t('prompt.enable')}
        </Button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            markDismissed(kind)
            setVisible(false)
          }}
          className="inline-flex min-h-11 cursor-pointer items-center px-2 font-display text-caption font-bold text-cream-dim hover:text-cream"
        >
          {t('prompt.later')}
        </button>
      </div>
    </div>
  )
}
