import type { ConnectedApp, Connections } from '@ep/contracts'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { useSession } from '../../lib/auth-client.ts'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { Choice } from '../../ui/Choice.tsx'
import { Meter } from '../../ui/Meter.tsx'
import { loginPath } from '../entry/returnPath.ts'
import { disconnectApp, useConnections } from './connectionsApi.ts'

const GUIDES = ['claude', 'claudeCode', 'chatgpt', 'other'] as const
type Guide = (typeof GUIDES)[number]
const COPIED_MS = 2_000

/** Which AI apps may work on this person's stories, and how to add one. */
export function ConnectedApps() {
  const { t } = useTranslation('settings')
  const { data: session } = useSession()
  const { state, refresh } = useConnections(Boolean(session?.user))

  if (!session?.user) {
    return (
      <Card variant="stage" className="flex flex-col items-start gap-4 p-6">
        <Heading />
        <Link href={loginPath('/settings?tab=agents')} className={buttonClass('primary')}>
          {t('account.signInCta')}
        </Link>
      </Card>
    )
  }
  if (typeof state === 'string') {
    return (
      <Card variant="stage" className="flex flex-col items-start gap-4 p-6">
        <Heading />
        <p role="status" className="text-body text-cream-dim">
          {t(state === 'failed' ? 'agents.failed' : 'agents.loading')}
        </p>
        {state === 'failed' && (
          <Button variant="secondary" onClick={() => void refresh()}>
            {t('agents.retry')}
          </Button>
        )}
      </Card>
    )
  }
  return (
    <>
      <Card variant="stage" className="flex flex-col gap-5 p-6">
        <Heading />
        <AppList apps={state.apps} onChanged={refresh} />
        <Usage edits={state.edits} />
      </Card>
      <HowTo url={state.url} />
    </>
  )
}

function Heading() {
  const { t } = useTranslation('settings')
  return (
    <div>
      <h2 className="font-display text-title font-extrabold text-cream">{t('agents.heading')}</h2>
      <p className="mt-1 max-w-prose text-body text-cream-dim">{t('agents.intro')}</p>
    </div>
  )
}

function AppList({ apps, onChanged }: { apps: ConnectedApp[]; onChanged: () => Promise<void> }) {
  const { t } = useTranslation('settings')
  if (apps.length === 0) {
    return (
      <p className="rounded-md border-2 border-dashed border-cream/25 p-4 text-body text-cream-dim">
        {t('agents.none')}
      </p>
    )
  }
  return (
    <ul className="flex flex-col divide-y-2 divide-cream/10">
      {apps.map((app) => (
        <AppRow key={app.id} app={app} onChanged={onChanged} />
      ))}
    </ul>
  )
}

function AppRow({ app, onChanged }: { app: ConnectedApp; onChanged: () => Promise<void> }) {
  const { t, i18n } = useTranslation('settings')
  const [step, setStep] = useState<'idle' | 'sure' | 'busy' | 'failed'>('idle')
  const since = new Date(app.since).toLocaleDateString(i18n.language, { dateStyle: 'medium' })

  async function disconnect() {
    setStep('busy')
    try {
      await disconnectApp(app.id)
      await onChanged()
    } catch {
      setStep('failed')
    }
  }
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="font-display text-lead font-bold wrap-anywhere text-cream">{app.name}</p>
        <p className="text-small wrap-anywhere text-cream-dim">
          {[app.site, t(app.canEdit ? 'agents.canEdit' : 'agents.canRead'), since].join(' · ')}
        </p>
        {step === 'failed' && (
          <p role="alert" className="text-small font-bold text-onair">
            {t('agents.disconnectFailed')}
          </p>
        )}
      </div>
      {step === 'sure' || step === 'busy' ? (
        <div className="flex gap-2">
          <Button variant="secondary" disabled={step === 'busy'} onClick={() => setStep('idle')}>
            {t('agents.keep')}
          </Button>
          <Button variant="danger" disabled={step === 'busy'} onClick={() => void disconnect()}>
            {t('agents.disconnectSure')}
          </Button>
        </div>
      ) : (
        <Button
          variant="secondary"
          aria-label={t('agents.disconnectApp', { name: app.name })}
          onClick={() => setStep('sure')}
        >
          {t('agents.disconnect')}
        </Button>
      )}
    </li>
  )
}

function Usage({ edits: { used, limit } }: Pick<Connections, 'edits'>) {
  const { t } = useTranslation('settings')
  return (
    <div className="border-t-2 border-ink pt-4">
      <Meter
        label={t('agents.usage')}
        value={used}
        max={limit}
        tone={used >= limit ? 'onair' : 'marquee'}
      />
      <p className="mt-2 text-small text-cream-dim">{t('agents.usageNote')}</p>
    </div>
  )
}

function HowTo({ url }: { url: string }) {
  const { t } = useTranslation('settings')
  const [guide, setGuide] = useState<Guide>('claude')
  const steps = t(`agents.guides.${guide}.steps`, { returnObjects: true }) as readonly string[]
  return (
    <Card variant="stage" className="flex flex-col gap-4 p-6">
      <h2 className="font-display text-title font-extrabold text-cream">
        {t('agents.addHeading')}
      </h2>
      <CopyRow label={t('agents.link')} text={url} />
      <Choice
        label={t('agents.whichApp')}
        value={guide}
        options={GUIDES.map((id) => ({ value: id, label: t(`agents.guides.${id}.name`) }))}
        onPick={setGuide}
      />
      <ol className="ml-5 list-decimal space-y-2 text-body text-cream">
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      {guide === 'claudeCode' && (
        <CopyRow
          label={t('agents.command')}
          text={`claude mcp add --transport http excuse-podium ${url}`}
        />
      )}
    </Card>
  )
}

function CopyRow({ label, text }: { label: string; text: string }) {
  const { t } = useTranslation('settings')
  const [isCopied, setIsCopied] = useState(false)
  function copy() {
    navigator.clipboard?.writeText(text).then(
      () => {
        setIsCopied(true)
        setTimeout(() => setIsCopied(false), COPIED_MS)
      },
      // Without permission the text can still be selected by hand.
      () => undefined,
    )
  }
  return (
    <div>
      <p className="mb-1 font-display text-label font-bold text-cream-dim">{label}</p>
      <div className="flex flex-wrap items-center gap-2 rounded-md border-2 border-ink bg-ink p-2 pl-4">
        <code className="min-w-0 flex-1 text-small wrap-anywhere text-cream select-all">
          {text}
        </code>
        <Button onClick={copy}>
          <span aria-live="polite">{t(isCopied ? 'agents.copied' : 'agents.copy')}</span>
        </Button>
      </div>
    </div>
  )
}
