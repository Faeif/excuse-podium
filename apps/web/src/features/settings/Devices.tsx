import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { authClient, useSession } from '../../lib/auth-client.ts'
import { Button } from '../../ui/Button.tsx'
import { ago } from '../connections/AppStatus.tsx'
import { type DeviceKind, deviceKind } from './device.ts'

interface Device {
  id: string
  kind: DeviceKind
  seen: string
}

/** Where this account is signed in, and a way to end it everywhere but here. */
export function Devices() {
  const { t, i18n } = useTranslation('settings')
  const { data: session } = useSession()
  const [devices, setDevices] = useState<Device[] | 'loading' | 'stale' | 'failed'>('loading')
  const [hasFailed, setFailed] = useState(false)

  const load = useCallback(async () => {
    const { data, error } = await authClient
      .listSessions()
      .catch(() => ({ data: null, error: { status: 0 } }))
    setDevices(
      data
        ? data.map(({ id, userAgent, updatedAt }) => ({
            id,
            kind: deviceKind(userAgent),
            seen: new Date(updatedAt).toISOString(),
          }))
        : // The list is only shown to somebody who signed in lately.
          error?.status === 403
          ? 'stale'
          : 'failed',
    )
  }, [])
  useEffect(() => void load(), [load])

  const endOthers = async () => {
    const { error } = await authClient.revokeOtherSessions().catch(() => ({ error: true }))
    setFailed(Boolean(error))
    if (!error) await load()
  }

  const known = Array.isArray(devices) ? devices : []
  const here = session?.session.id
  const others = known.filter(({ id }) => id !== here)
  return (
    <section className="flex flex-col gap-3 border-t-2 border-ink pt-4">
      <h3 className="font-display text-lead font-bold text-cream">{t('security.devices')}</h3>
      {(devices === 'stale' || devices === 'failed') && (
        <p className="text-small text-cream-dim">{t(`security.devices_${devices}`)}</p>
      )}
      <ul className="flex flex-col gap-2">
        {known.map(({ id, kind, seen }) => (
          <li key={id} className="flex flex-wrap justify-between gap-x-4 text-body">
            <span>{t(`security.device.${kind}`)}</span>
            <span className={id === here ? 'font-bold text-saved' : 'text-cream-dim'}>
              {id === here ? t('security.here') : ago(seen, i18n.language)}
            </span>
          </li>
        ))}
      </ul>
      {(others.length > 0 || devices === 'stale' || devices === 'failed') && (
        <Button variant="secondary" className="self-start" onClick={() => void endOthers()}>
          {t('security.endOthers')}
        </Button>
      )}
      {hasFailed && (
        <p role="alert" className="text-small font-bold text-onair">
          {t('security.endFailed')}
        </p>
      )}
    </section>
  )
}
