import {
  APP_COINS_PER_DAY,
  type AppCoins,
  type AppCoinsChoice,
  type ConnectedApp,
  type Connections,
} from '@ep/contracts'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { useSession } from '../../lib/auth-client.ts'
import { Bone, Bones } from '../../ui/Bones.tsx'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { Choice } from '../../ui/Choice.tsx'
import { Logo } from '../../ui/Logo.tsx'
import { logoOfSite } from '../../ui/makers.ts'
import { loginPath } from '../entry/returnPath.ts'
import { Allowance } from '../plan/Allowance.tsx'
import { AppStatus, ago } from './AppStatus.tsx'
import { allowCoins, disconnectApp, useConnections } from './connectionsApi.ts'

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
        {state === 'failed' ? (
          <>
            <p role="alert" className="text-body text-cream-dim">
              {t('agents.failed')}
            </p>
            <Button variant="secondary" onClick={() => void refresh()}>
              {t('agents.retry')}
            </Button>
          </>
        ) : (
          <Bones label={t('agents.loading')} className="flex w-full items-center gap-4">
            <Bone className="size-12 shrink-0" />
            <span className="flex flex-1 flex-col gap-2">
              <Bone className="h-5 w-1/3" />
              <Bone className="h-3 w-2/3" />
            </span>
          </Bones>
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
        <CoinsForApps coins={state.coins} onChanged={refresh} />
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
  // The ones that were there when the page opened are nothing new.
  const known = useRef(new Set(apps.map(({ id }) => id)))
  const added = apps.find(({ id }) => !known.current.has(id))
  if (apps.length === 0) {
    return (
      <p className="rounded-md border-2 border-dashed border-cream/25 p-4 text-body text-cream-dim">
        {t('agents.none')}
      </p>
    )
  }
  return (
    <>
      <div role="status">
        {added && (
          <div className="flex items-start gap-3 rounded-md border-3 border-saved bg-ink p-4">
            <Logo id={logoOfSite(added.site)} className="size-8" />
            <div>
              <p className="font-display text-lead font-bold text-saved">
                {t('agents.isNew', { name: added.name })}
              </p>
              <p className="text-body text-cream">{t('agents.isNewHint')}</p>
            </div>
          </div>
        )}
      </div>
      <ul className="flex flex-col divide-y-2 divide-cream/10">
        {apps.map((app) => (
          <AppRow key={app.id} app={app} onChanged={onChanged} />
        ))}
      </ul>
    </>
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
      <span className="flex size-12 shrink-0 items-center justify-center rounded-md bg-ink text-cream">
        <Logo id={logoOfSite(app.site)} className="size-6" />
      </span>
      <div className="min-w-0 flex-1 basis-48">
        <p className="flex flex-wrap items-center gap-x-3 font-display text-lead font-bold wrap-anywhere text-cream">
          {app.name}
          <AppStatus app={app} />
        </p>
        <LastDeed last={app.last} />
        <p className="text-small wrap-anywhere text-cream-dim">
          {[
            app.site,
            t(app.canEdit ? 'agents.canEdit' : 'agents.canRead'),
            t('agents.since', { date: since }),
          ].join(' · ')}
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

function LastDeed({ last }: Pick<ConnectedApp, 'last'>) {
  const { t, i18n } = useTranslation('settings')
  if (!last) return <p className="text-body text-cream">{t('agents.unused')}</p>
  const { did, story, at } = last
  return (
    <p className="text-body wrap-anywhere text-cream">
      {did === 'making'
        ? t('agents.lastMade', { ago: ago(at, i18n.language) })
        : did &&
          t('agents.lastDid', {
            did: t(`agents.did.${did}`),
            title: story?.title ?? '',
            ago: ago(at, i18n.language),
          })}{' '}
      {story && (
        <Link href={`/create/${story.id}`} className="font-bold text-marquee underline">
          {t('agents.openStory')}
        </Link>
      )}
    </p>
  )
}

function Usage({ edits }: Pick<Connections, 'edits'>) {
  const { t } = useTranslation('settings')
  return (
    <div className="border-t-2 border-ink pt-4">
      <Allowance label={t('agents.usage')} {...edits} />
      <p className="mt-2 text-small text-cream-dim">{t('agents.usageNote')}</p>
    </div>
  )
}

/** Pictures and clips cost coins, so an app makes none until its person says how many a day. */
function CoinsForApps({ coins, onChanged }: { coins: AppCoins; onChanged: () => Promise<void> }) {
  const { t } = useTranslation('settings')
  const [wanted, setWanted] = useState<AppCoinsChoice['perDay'] | null>(null)
  const [isFailed, setFailed] = useState(false)
  const choose = async (perDay: AppCoinsChoice['perDay']) => {
    setWanted(perDay)
    setFailed(false)
    try {
      await allowCoins(perDay)
      await onChanged()
    } catch {
      setFailed(true)
    }
    setWanted(null)
  }
  const { perDay, used } = coins
  return (
    <section aria-labelledby="app-coins" className="flex flex-col gap-3 border-t-2 border-ink pt-4">
      <div>
        <h3 id="app-coins" className="font-display text-lead font-bold text-cream">
          {t('agents.coins.heading')}
        </h3>
        <p className="max-w-prose text-small text-cream-dim">{t('agents.coins.hint')}</p>
      </div>
      <Choice
        label={t('agents.coins.label')}
        value={wanted ?? APP_COINS_PER_DAY.find((one) => one === perDay)}
        options={APP_COINS_PER_DAY.map((value) => ({
          value,
          label: value === 0 ? t('agents.coins.none') : t('agents.coins.perDay', { count: value }),
        }))}
        onPick={(next) => void choose(next)}
      />
      {perDay > 0 && <Allowance label={t('agents.coins.used')} used={used} limit={perDay} />}
      {isFailed && (
        <p role="alert" className="text-small font-bold text-onair">
          {t('agents.coins.failed')}
        </p>
      )}
    </section>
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
