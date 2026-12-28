import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  type BeforeInstallPromptEvent,
  isIosBrowser,
  isStandaloneDisplay,
  onInstallPromptChange,
  triggerNativeInstallPrompt,
} from '../../lib/pwa.ts'
import { Button, Card, Pill } from '../../ui/index.ts'

export function InstallAppCard() {
  const { t } = useTranslation('notifications')
  const [standalone] = useState(isStandaloneDisplay)
  const [ios] = useState(isIosBrowser)
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null)
  const [installing, setInstalling] = useState(false)

  useEffect(() => onInstallPromptChange(setInstallEvent), [])

  async function handleInstall() {
    setInstalling(true)
    try {
      await triggerNativeInstallPrompt()
    } finally {
      setInstalling(false)
    }
  }

  return (
    <Card variant="stage" className="flex flex-col gap-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-title font-extrabold text-cream">
          {t('install.heading')}
        </h2>
        {standalone && <Pill tone="saved">{t('install.installedBadge')}</Pill>}
      </div>
      <p className="text-body text-cream-dim">{t('install.desc')}</p>

      {!standalone && installEvent && (
        <div>
          <Button variant="primary" disabled={installing} onClick={() => void handleInstall()}>
            {t('install.button')}
          </Button>
        </div>
      )}

      {!standalone && !installEvent && ios && (
        <div className="flex flex-col gap-1.5 rounded-md border-2 border-ink-soft bg-ink p-4">
          <p className="font-display text-label font-bold text-marquee">{t('install.iosTitle')}</p>
          <p className="text-small text-cream">{t('install.iosStep1')}</p>
          <p className="text-small text-cream">{t('install.iosStep2')}</p>
        </div>
      )}

      {!standalone && !installEvent && !ios && (
        <p className="text-small text-cream-dim">{t('install.unsupportedHint')}</p>
      )}
    </Card>
  )
}
