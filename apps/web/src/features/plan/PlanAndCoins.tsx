import type { PlanId, PlanView } from '@ep/contracts'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'wouter'
import { BillingModals } from '../../components/BillingModals.tsx'
import { useSession } from '../../lib/auth-client.ts'
import { formatPackPrice } from '../../lib/billing.ts'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { Meter } from '../../ui/Meter.tsx'
import { type CoinWallet, useCoinWallet } from '../../voice/useCoinWallet.ts'
import { loginPath } from '../entry/returnPath.ts'
import { openMembership, usePlan } from './planApi.ts'

const PLAN_PATH = '/settings?tab=plan'

/** What somebody has, what is left of it, and how to get more. */
export function PlanAndCoins() {
  const { t, i18n } = useTranslation('settings')
  const [, navigate] = useLocation()
  const { data: session } = useSession()
  const isSignedIn = Boolean(session?.user)
  const billing = useCoinWallet({
    enabled: isSignedIn,
    playerToken: null,
    apiBase: '',
    defaultCurrency: i18n.language.startsWith('th') ? 'thb' : 'usd',
  })
  const { plan, refresh } = usePlan(isSignedIn, billing.wallet)

  if (!isSignedIn) {
    return (
      <Section title={t('plan.heading')}>
        <p className="text-body text-cream-dim">{t('plan.signIn')}</p>
        <Link href={loginPath(PLAN_PATH)} className={`${buttonClass('primary')} self-start`}>
          {t('account.signInCta')}
        </Link>
      </Section>
    )
  }
  if (typeof plan === 'string') {
    return (
      <Section title={t('plan.heading')}>
        <p role="status" className="text-body text-cream-dim">
          {t(`plan.${plan}`)}
        </p>
        {plan === 'failed' && (
          <Button variant="secondary" className="self-start" onClick={() => void refresh()}>
            {t('plan.retry')}
          </Button>
        )}
      </Section>
    )
  }
  return (
    <>
      <Mine plan={plan} />
      <Coins billing={billing} isMember={plan.plan === 'member'} />
      <Compare plan={plan} billing={billing} />
      <History history={plan.history} />
      <BillingModals billing={billing} onSignIn={() => navigate(loginPath(PLAN_PATH))} />
    </>
  )
}

function Section({
  title,
  aside,
  children,
}: {
  title: string
  aside?: ReactNode
  children: ReactNode
}) {
  return (
    <Card variant="stage" className="flex flex-col gap-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-title font-extrabold text-cream">{title}</h2>
        {aside}
      </div>
      {children}
    </Card>
  )
}

function Mine({ plan: { plan, until, stories, edits } }: { plan: PlanView }) {
  const { t, i18n } = useTranslation('settings')
  const tone = ({ used, limit }: PlanView['stories']) => (used >= limit ? 'onair' : 'marquee')
  return (
    <Section title={t('plan.heading')} aside={plan === 'member' && <ManageMembership />}>
      <div>
        <p className="font-display text-display font-black text-marquee italic">
          {t(`plan.name.${plan}`)}
        </p>
        {until && (
          <p className="text-body text-cream-dim">
            {t('plan.until', {
              date: new Date(until).toLocaleDateString(i18n.language, { dateStyle: 'long' }),
            })}
          </p>
        )}
      </div>
      <Meter
        label={t('plan.stories')}
        value={stories.used}
        max={stories.limit}
        tone={tone(stories)}
      />
      <Meter label={t('plan.edits')} value={edits.used} max={edits.limit} tone={tone(edits)} />
    </Section>
  )
}

function ManageMembership() {
  const { t } = useTranslation('settings')
  const [state, setState] = useState<'idle' | 'opening' | 'left' | 'none' | 'failed'>('idle')
  const open = async () => {
    setState('opening')
    setState(await openMembership())
  }
  return (
    <div className="flex flex-col items-start gap-1 sm:items-end">
      <Button
        variant="secondary"
        disabled={state === 'opening' || state === 'left'}
        onClick={() => void open()}
      >
        {t('plan.manage')}
      </Button>
      <p role="status" className="text-caption text-cream-dim">
        {state === 'none' && t('plan.manageNone')}
        {state === 'failed' && t('plan.manageFailed')}
        {state !== 'none' && state !== 'failed' && t('plan.manageNote')}
      </p>
    </div>
  )
}

function Coins({ billing, isMember }: { billing: CoinWallet; isMember: boolean }) {
  const { t, i18n } = useTranslation('settings')
  const { wallet } = billing
  if (!wallet) return null
  const kinds = [
    ['bought', wallet.paidBalance],
    ['bonus', wallet.promoBalance],
    ['trial', wallet.aiTrialBalance],
  ] as const
  return (
    <Section
      title={t('plan.coins')}
      aside={
        // For everybody else the next thing to do is joining, further down.
        <Button variant={isMember ? 'primary' : 'secondary'} onClick={billing.openCoinShop}>
          {t('plan.topUp')}
        </Button>
      }
    >
      <dl className="grid gap-px overflow-hidden rounded-md bg-ink-soft sm:grid-cols-3">
        {kinds.map(([kind, coins]) => (
          <div
            key={kind}
            className="grid grid-cols-[1fr_auto] items-center gap-x-4 bg-ink p-4 sm:block"
          >
            <dt className="font-display text-label font-bold text-cream">{t(`plan.${kind}`)}</dt>
            <dd className="row-span-2 font-display text-title font-black text-marquee tabular-nums">
              {coins.toLocaleString(i18n.language)}
            </dd>
            <dd className="text-caption text-cream-dim">{t(`plan.${kind}Note`)}</dd>
          </div>
        ))}
      </dl>
    </Section>
  )
}

function Compare({ plan, billing }: { plan: PlanView; billing: CoinWallet }) {
  const { t, i18n } = useTranslation('settings')
  const card = billing.catalog?.packs.find(({ mode }) => mode === 'subscription')
  const price = card && formatPackPrice(card.amount, card.currency, i18n.language)
  const has = (id: PlanId) => [
    t('plan.has.stories', { count: plan.plans[id].stories }),
    t('plan.has.pictures', { count: plan.plans[id].pictures }),
    t('plan.has.edits', { count: plan.plans[id].connectorEdits }),
  ]
  return (
    <Section title={t('plan.compare')}>
      <div className="grid gap-4 lg:grid-cols-2">
        <Offer
          name={t('plan.name.free')}
          price={t('plan.noCost')}
          lines={[t('plan.has.free'), ...has('free')]}
        >
          {plan.plan === 'free' && <Current />}
        </Offer>
        <Offer
          name={t('plan.name.member')}
          price={price ? t('plan.perMonth', { price }) : ''}
          lines={[
            ...(card
              ? [t('plan.has.coins', { coins: card.coins, daily: card.dailyBonusCoins ?? 0 })]
              : []),
            ...has('member'),
            t('plan.has.cancel'),
          ]}
          isBest
        >
          {plan.plan === 'member' ? (
            <Current />
          ) : (
            <Button
              disabled={!card?.available || billing.checkoutPackId !== null}
              onClick={() => card && void billing.startCheckout(card.id, billing.currency)}
            >
              {card?.available && price ? t('plan.join', { price }) : t('plan.notYet')}
            </Button>
          )}
        </Offer>
      </div>
    </Section>
  )
}

function Offer({
  name,
  price,
  lines,
  isBest = false,
  children,
}: {
  name: string
  price: string
  lines: string[]
  isBest?: boolean
  children: ReactNode
}) {
  return (
    <section
      className={`flex flex-col gap-3 rounded-card border-3 bg-ink p-5 ${isBest ? 'border-marquee' : 'border-cream/15'}`}
    >
      <div>
        <h3 className="font-display text-lead font-extrabold text-cream">{name}</h3>
        <p className="text-body text-cream-dim">{price}</p>
      </div>
      <ul className="flex flex-1 flex-col gap-2 text-body text-cream">
        {lines.map((line) => (
          <li key={line} className="flex gap-2">
            <span aria-hidden="true" className="text-saved">
              ✓
            </span>
            {line}
          </li>
        ))}
      </ul>
      {children}
    </section>
  )
}

function Current() {
  const { t } = useTranslation('settings')
  return (
    <p className="flex min-h-11 items-center justify-center rounded-pill border-2 border-saved font-display text-label font-bold text-saved">
      {t('plan.current')}
    </p>
  )
}

function History({ history }: Pick<PlanView, 'history'>) {
  const { t, i18n } = useTranslation('settings')
  const signed = new Intl.NumberFormat(i18n.language, { signDisplay: 'exceptZero' })
  return (
    <Section title={t('plan.history')}>
      {history.length === 0 && <p className="text-body text-cream-dim">{t('plan.historyNone')}</p>}
      <ul className="divide-y-2 divide-cream/10">
        {history.map(({ id, at, kind, coins }) => (
          <li key={id} className="flex items-baseline justify-between gap-3 py-2 text-body">
            <span className="min-w-0 text-cream">
              {t(`plan.kind.${kind}`)}
              <time dateTime={at} className="ml-2 text-caption text-cream-dim">
                {new Date(at).toLocaleString(i18n.language, {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </time>
            </span>
            <span
              className={`font-display font-bold tabular-nums ${coins > 0 ? 'text-saved' : 'text-cream'}`}
            >
              {signed.format(coins)}
            </span>
          </li>
        ))}
      </ul>
    </Section>
  )
}
