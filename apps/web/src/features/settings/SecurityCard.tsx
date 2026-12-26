import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { authClient } from '../../lib/auth-client.ts'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { useSignInWays } from '../entry/useSignIn.ts'
import { ChangePassword } from './ChangePassword.tsx'
import { Devices } from './Devices.tsx'

const ROW = 'flex flex-wrap items-center justify-between gap-3 border-t-2 border-ink pt-4'

/** How somebody gets into their account, and who else is in it right now. */
export function SecurityCard() {
  const { t } = useTranslation('settings')
  const ways = useSignInWays()
  const { linked, reload } = useLinked()
  const [isChanging, setChanging] = useState(false)
  const [isChanged, setChanged] = useState(false)

  return (
    <Card variant="stage" className="flex flex-col gap-4 p-6">
      <h2 className="font-display text-title font-extrabold text-cream">{t('security.heading')}</h2>
      {linked === 'failed' && (
        <div role="alert" className={ROW}>
          <p className="text-body">{t('security.loadFailed')}</p>
          <Button variant="secondary" onClick={reload}>
            {t('security.retry')}
          </Button>
        </div>
      )}
      {Array.isArray(linked) && (
        <>
          <section className={ROW}>
            <Way
              name={t('security.password')}
              detail={t(
                linked.includes('credential') ? 'security.passwordSet' : 'security.passwordNone',
              )}
            />
            {linked.includes('credential') && !isChanging && (
              <Button variant="secondary" onClick={() => setChanging(true)}>
                {t('security.change')}
              </Button>
            )}
          </section>
          {isChanged && (
            <p role="status" className="text-body font-bold text-saved">
              {t('security.changed')}
            </p>
          )}
          {isChanging && (
            <ChangePassword
              onCancel={() => setChanging(false)}
              onChanged={() => {
                setChanging(false)
                setChanged(true)
              }}
            />
          )}
          {(ways.google || linked.includes('google')) && (
            <section className={ROW}>
              <Way
                name="Google"
                detail={t(linked.includes('google') ? 'security.googleOn' : 'security.googleOff')}
              />
              {!linked.includes('google') && <ConnectGoogle />}
            </section>
          )}
        </>
      )}
      <Devices key={String(isChanged)} />
      <section className={ROW}>
        <Way name={t('security.delete')} detail={t('security.deleteDetail')} />
        <Link href="/settings?tab=data" className={buttonClass('ghost')}>
          {t('security.deleteCta')}
        </Link>
      </section>
    </Card>
  )
}

function Way({ name, detail }: { name: string; detail: string }) {
  return (
    <div className="min-w-0 flex-1 basis-56">
      <h3 className="font-display text-lead font-bold text-cream">{name}</h3>
      <p className="text-small text-cream-dim">{detail}</p>
    </div>
  )
}

function ConnectGoogle() {
  const { t } = useTranslation('settings')
  const back = '/settings?tab=account'
  const [hasFailed, setFailed] = useState(() => new URLSearchParams(location.search).has('error'))
  const connect = async () => {
    const { error } = await authClient
      .linkSocial({ provider: 'google', callbackURL: back, errorCallbackURL: back })
      .catch(() => ({ error: true }))
    if (error) setFailed(true)
  }
  return (
    <>
      <Button variant="secondary" onClick={() => void connect()}>
        {t('security.googleConnect')}
      </Button>
      {hasFailed && (
        <p role="alert" className="w-full text-small font-bold text-onair">
          {t('security.googleFailed')}
        </p>
      )}
    </>
  )
}

function useLinked() {
  const [linked, setLinked] = useState<string[] | 'loading' | 'failed'>('loading')
  const load = useCallback(async () => {
    const { data } = await authClient.listAccounts().catch(() => ({ data: null }))
    setLinked(data ? data.map(({ providerId }) => providerId) : 'failed')
  }, [])
  useEffect(() => void load(), [load])
  return { linked, reload: () => void load() }
}
