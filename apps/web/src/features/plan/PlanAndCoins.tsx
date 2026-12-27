import type { PlanId, PlanLimits, PlanView } from '@ep/contracts'
import type { TFunction } from 'i18next'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'wouter'
import { BillingModals } from '../../components/BillingModals.tsx'
import { useSession } from '../../lib/auth-client.ts'
import { formatPackPrice } from '../../lib/billing.ts'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { type CoinWallet, useCoinWallet } from '../../voice/useCoinWallet.ts'
import { loginPath } from '../entry/returnPath.ts'
import { Allowance } from './Allowance.tsx'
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
      <Coins billing={billing} isMember={plan.plan !== 'free'} />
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
  return (
    <Section title={t('plan.heading')} aside={plan !== 'free' && <ManageMembership />}>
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
      <Allowance label={t('plan.stories')} {...stories} />
      <Allowance label={t('plan.edits')} {...edits} />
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
    ['bought', wallet.paidBalance, 'text-marquee'],
    ['bonus', wallet.promoBalance, 'text-saved'],
    ['trial', wallet.aiTrialBalance, 'text-cream'],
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
        {kinds.map(([kind, coins, tone]) => (
          <div
            key={kind}
            className="grid grid-cols-[1fr_auto] items-center gap-x-4 bg-ink p-4 sm:block"
          >
            <dt className={`font-display text-label font-bold ${tone}`}>{t(`plan.${kind}`)}</dt>
            <dd className={`row-span-2 font-display text-title font-black tabular-nums ${tone}`}>
              {coins.toLocaleString(i18n.language)}
            </dd>
            <dd className="text-caption text-cream-dim">{t(`plan.${kind}Note`)}</dd>
          </div>
        ))}
      </dl>
    </Section>
  )
}

const PACKS = { member: 'pass_99', creator: 'creator_299' } as const
/** The one plan that is pointed at: the next one up. */
const NEXT: Record<PlanId, PlanId | null> = { free: 'member', member: 'creator', creator: null }

function Compare({ plan, billing }: { plan: PlanView; billing: CoinWallet }) {
  const { t } = useTranslation('settings')
  return (
    <Section title={t('plan.compare')}>
      <div className="grid gap-4 lg:grid-cols-3">
        <Offer
          name={t('plan.name.free')}
          price={t('plan.noCost')}
          lines={[t('plan.has.free'), ...allowancesOf(t, plan.plans.free)]}
        >
          {plan.plan === 'free' && <Current />}
        </Offer>
        <MonthlyOffer id="member" plan={plan} billing={billing} />
        <MonthlyOffer id="creator" plan={plan} billing={billing} />
      </div>
    </Section>
  )
}

const allowancesOf = (
  t: TFunction<'settings'>,
  { stories, pictures, connectorEdits, styles }: PlanLimits,
) => [
  stories === null ? t('plan.has.anyStories') : t('plan.has.stories', { count: stories }),
  t('plan.has.pictures', { count: pictures }),
  connectorEdits === null ? t('plan.has.anyEdits') : t('plan.has.edits', { count: connectorEdits }),
  ...(styles > 0 ? [t('plan.has.style')] : []),
]

interface MonthlyOfferProps {
  id: keyof typeof PACKS
  plan: PlanView
  billing: CoinWallet
}

function MonthlyOffer({ id, plan, billing }: MonthlyOfferProps) {
  const { t, i18n } = useTranslation('settings')
  const card = billing.catalog?.packs.find((pack) => pack.id === PACKS[id])
  const price = card && formatPackPrice(card.amount, card.currency, i18n.language)
  const isNext = NEXT[plan.plan] === id
  const { coins = 0, dailyBonusCoins: daily = 0 } = card ?? {}
  return (
    <Offer
      name={t(`plan.name.${id}`)}
      price={price ? t('plan.perMonth', { price }) : ''}
      lines={[
        ...(card ? [t(daily ? 'plan.has.coins' : 'plan.has.monthlyCoins', { coins, daily })] : []),
        ...allowancesOf(t, plan.plans[id]),
        t(id === 'creator' && plan.plan === 'member' ? 'plan.has.switch' : 'plan.has.cancel'),
      ]}
      isBest={isNext}
    >
      {plan.plan === id && <Current />}
      {(isNext || plan.plan === 'free') && (
        <Button
          variant={isNext ? 'primary' : 'secondary'}
          disabled={!card?.available || billing.checkoutPackId !== null}
          onClick={() => card && void billing.startCheckout(card.id, billing.currency)}
        >
          {card?.available && price ? t('plan.join', { price }) : t('plan.notYet')}
        </Button>
      )}
    </Offer>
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
