import type { PushCategory, PushStatusResponse } from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSession } from '../../lib/auth-client.ts'
import {
  fetchPushStatus,
  getNotificationPermission,
  isIosBrowser,
  isPushSupported,
  isStandaloneDisplay,
  subscribeDevicePush,
  unsubscribeDevicePush,
  updatePushPreferences,
} from '../../lib/pwa.ts'
import { Card } from '../../ui/Card.tsx'
import { Switch } from '../../ui/Switch.tsx'

const CATEGORIES: readonly PushCategory[] = [
  'challenge_reply',
  'voice_ready',
  'story_review',
  'story_milestone',
  'inbox_message',
  'daily_reminder',
]

export function PushSettingsCard() {
  const { t, i18n } = useTranslation('notifications')
  const { data: session } = useSession()
  const [status, setStatus] = useState<PushStatusResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [permission, setPermission] = useState(getNotificationPermission)

  const supported = isPushSupported()
  const needsIosInstall = isIosBrowser() && !isStandaloneDisplay()
  const locale = normalizeLocale(i18n.resolvedLanguage ?? i18n.language)

  useEffect(() => {
    if (!session?.user) {
      setStatus(null)
      return
    }
    let active = true
    setLoading(true)
    void fetchPushStatus()
      .then((res) => {
        if (active) setStatus(res)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [session?.user])

  async function handleMasterToggle(nextOn: boolean) {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      if (nextOn) {
        const updated = await subscribeDevicePush(locale)
        setStatus(updated)
      } else {
        const updated = await unsubscribeDevicePush()
        if (updated) {
          setStatus(updated)
        } else {
          setStatus((prev) => (prev ? { ...prev, subscribed: false, deviceCount: 0 } : prev))
        }
      }
      setPermission(getNotificationPermission())
    } catch {
      setPermission(getNotificationPermission())
      setError(t('settings.errorSave'))
    } finally {
      setBusy(false)
    }
  }

  async function handleQuietToggle(quietHoursEnabled: boolean) {
    if (busy || !status?.subscribed) return
    setBusy(true)
    setError(null)
    try {
      const updated = await updatePushPreferences({ quietHoursEnabled, locale })
      setStatus(updated)
    } catch {
      setError(t('settings.errorSave'))
    } finally {
      setBusy(false)
    }
  }

  async function handleCategoryToggle(category: PushCategory, enabled: boolean) {
    if (busy || !status?.subscribed) return
    setBusy(true)
    setError(null)
    try {
      const updated = await updatePushPreferences({
        prefs: { [category]: enabled },
        locale,
      })
      setStatus(updated)
    } catch {
      setError(t('settings.errorSave'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card variant="stage" className="flex flex-col gap-5 p-6">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-title font-extrabold text-cream">
          {t('settings.heading')}
        </h2>
        <p className="text-body text-cream-dim">{t('settings.desc')}</p>
      </div>

      {!session?.user ? (
        <p className="text-small text-cream-dim">{t('settings.signInHint')}</p>
      ) : needsIosInstall ? (
        <p className="rounded-md border-2 border-marquee/60 bg-ink p-4 text-small text-cream">
          {t('settings.iosInstallRequired')}
        </p>
      ) : !supported ? (
        <p className="text-small text-cream-dim">{t('settings.unsupported')}</p>
      ) : loading ? null : status && !status.enabled ? (
        <p className="text-small text-cream-dim">{t('settings.notConfigured')}</p>
      ) : permission === 'denied' ? (
        <p className="rounded-md border-2 border-onair/70 bg-ink p-4 text-small text-cream">
          {t('settings.permissionDenied')}
        </p>
      ) : (
        <>
          <Switch
            isOn={Boolean(status?.subscribed)}
            onChange={(next) => void handleMasterToggle(next)}
          >
            <span className="block font-display text-body font-bold text-cream">
              {t('settings.masterTitle')}
            </span>
            <span className="text-small text-cream-dim">
              {busy
                ? status?.subscribed
                  ? t('settings.disabling')
                  : t('settings.enabling')
                : status?.subscribed
                  ? t('settings.masterDesc', { count: status.deviceCount })
                  : t('settings.masterDescOff')}
            </span>
          </Switch>

          {status?.subscribed && (
            <>
              <div className="border-t-2 border-ink pt-4">
                <Switch
                  isOn={status.quietHoursEnabled}
                  onChange={(next) => void handleQuietToggle(next)}
                >
                  <span className="block font-display text-body font-bold text-cream">
                    {t('settings.quietHoursTitle')}
                  </span>
                  <span className="text-small text-cream-dim">{t('settings.quietHoursDesc')}</span>
                </Switch>
              </div>

              <div className="flex flex-col gap-3 border-t-2 border-ink pt-4">
                <h3 className="font-display text-label font-bold text-marquee">
                  {t('settings.categoriesHeading')}
                </h3>
                {CATEGORIES.map((category) => (
                  <Switch
                    key={category}
                    isOn={status.prefs[category]}
                    onChange={(next) => void handleCategoryToggle(category, next)}
                  >
                    <span className="block font-display text-body font-bold text-cream">
                      {t(`settings.categories.${category}.title`)}
                    </span>
                    <span className="text-small text-cream-dim">
                      {t(`settings.categories.${category}.desc`)}
                    </span>
                  </Switch>
                ))}
              </div>
            </>
          )}

          {error && <p className="text-small font-bold text-onair">{error}</p>}
        </>
      )}
    </Card>
  )
}
