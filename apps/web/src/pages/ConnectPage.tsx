import { type ReactNode, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearch } from 'wouter'
import { z } from 'zod'
import { authClient, useSession } from '../lib/auth-client.ts'
import { BrandLogo } from '../ui/BrandLogo.tsx'
import { Button, buttonClass, StageFrame } from '../ui/index.ts'
import { Switch } from '../ui/Switch.tsx'

const REQUEST_TIMEOUT_MS = 8_000
const AppInfo = z.object({ client_name: z.string().nullish() })
const ON_THIS_COMPUTER = ['localhost', '127.0.0.1', '[::1]']

/** Where the app gets its access sent to. Unlike its name, an app cannot make this up. */
function siteOf(address: string | null) {
  if (!address || !URL.canParse(address)) return null
  const { hostname, host, protocol } = new URL(address)
  if (ON_THIS_COMPUTER.includes(hostname)) return 'this-computer'
  return host || protocol
}

/** An AI app asks to work on somebody's stories. */
export function ConnectPage() {
  const { t } = useTranslation('settings')
  const query = new URLSearchParams(useSearch())
  const clientId = query.get('client_id')
  const site = siteOf(query.get('redirect_uri'))
  const scopes = (query.get('scope') ?? '').split(' ')
  const { data: session } = useSession()
  const [name, setName] = useState<string | null>(null)
  const [mayEdit, setMayEdit] = useState(true)
  const [state, setState] = useState<'idle' | 'sending' | 'failed'>('idle')

  useEffect(() => {
    if (!clientId) return
    const path = `/api/auth/oauth2/public-client?client_id=${encodeURIComponent(clientId)}`
    fetch(path, { credentials: 'include', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
      .then(async (response) => (response.ok ? AppInfo.parse(await response.json()) : null))
      .then((info) => setName(info?.client_name ?? null))
      .catch(() => setName(null))
  }, [clientId])

  if (!clientId || !site) {
    return (
      <Sheet title={t('connect.brokenTitle')}>
        <p className="text-body">{t('connect.broken')}</p>
        <Link href="/settings?tab=agents" className={buttonClass('primary', 'lg')}>
          {t('connect.toSettings')}
        </Link>
      </Sheet>
    )
  }

  async function answer(accept: boolean) {
    setState('sending')
    const granted = scopes.filter((scope) => mayEdit || scope !== 'stories:write').join(' ')
    // Answering sends the browser back to the app, so there is nothing to do when it works.
    const { error } = await authClient
      .$fetch('/oauth2/consent', {
        method: 'POST',
        body: { accept, ...(accept && { scope: granted }) },
        timeout: REQUEST_TIMEOUT_MS,
      })
      .catch(() => ({ error: true }))
    if (error) setState('failed')
  }

  const app = name ?? t('connect.unnamed')
  const isSending = state === 'sending'
  return (
    <Sheet title={t('connect.title', { app })}>
      <p className="text-body">
        {site === 'this-computer' ? t('connect.fromComputer') : t('connect.from', { site })}
      </p>
      <ul className="flex flex-col gap-2 text-body">
        {(['read', 'saves', 'never'] as const).map((line) => (
          <li key={line} className="flex gap-2">
            <span aria-hidden="true">{line === 'never' ? '✕' : '✓'}</span>
            {t(`connect.${line}`)}
          </li>
        ))}
      </ul>
      {scopes.includes('stories:write') && (
        <div className="rounded-md bg-ink p-4">
          <Switch isOn={mayEdit} onChange={setMayEdit}>
            <span className="block font-display text-body font-bold text-cream">
              {t('connect.mayEdit')}
            </span>
            <span className="text-small text-cream-dim">{t('connect.mayEditNote')}</span>
          </Switch>
        </div>
      )}
      {state === 'failed' && (
        <p role="alert" className="rounded-md bg-ink px-3 py-2 text-label text-cream">
          {t('connect.failed')}
        </p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <Button size="lg" className="flex-1" disabled={isSending} onClick={() => void answer(true)}>
          {t('connect.allow')}
        </Button>
        <Button
          size="lg"
          variant="secondary"
          className="flex-1"
          disabled={isSending}
          onClick={() => void answer(false)}
        >
          {t('connect.refuse')}
        </Button>
      </div>
      {session?.user && (
        <p className="text-caption text-muted-on-cream">
          {t('connect.as', { email: session.user.email })}
        </p>
      )}
    </Sheet>
  )
}

function Sheet({ title, children }: { title: string; children: ReactNode }) {
  return (
    <StageFrame hideNav>
      <BrandLogo className="mx-auto mt-4" />
      <section className="mx-auto my-6 flex w-full max-w-md flex-col gap-4 rounded-lg border-3 border-ink bg-cream p-5 text-ink shadow-offset-marquee sm:p-7">
        <h1 className="font-display text-title font-black italic wrap-anywhere">{title}</h1>
        {children}
      </section>
    </StageFrame>
  )
}
