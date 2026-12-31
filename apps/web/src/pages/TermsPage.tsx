import type { AssetId } from '@ep/assets'
import { LEGAL_CONFIG } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { Card, Pill, StageFrame, Sticker } from '../ui/index.ts'

const PROMISES = [
  { key: 'fun', sticker: 'sticker.party', shadow: 'shadow-offset-saved' },
  { key: 'yours', sticker: 'sticker.pencil', shadow: 'shadow-offset-marquee' },
  { key: 'score', sticker: 'sticker.robot', shadow: 'shadow-offset-onair' },
] as const satisfies readonly { key: string; sticker: AssetId; shadow: string }[]
const RULES = ['host', 'people', 'voice', 'coins', 'change'] as const

export function TermsPage() {
  const { t } = useTranslation('settings')
  const { t: tg } = useTranslation()
  const clauses = tg('growth.legal.termsClauses', {
    returnObjects: true,
    age: LEGAL_CONFIG.defaultMinAge,
    hours: LEGAL_CONFIG.reportSlaHours,
    law: LEGAL_CONFIG.governingLaw,
  }) as Array<{ t: string; b: string }>

  return (
    <StageFrame>
      <article className="mx-auto flex max-w-4xl flex-col gap-6">
        <header className="flex flex-col gap-2">
          <Link
            href="/settings?tab=about"
            className="inline-flex min-h-11 items-center self-start font-display text-label font-bold text-cream-dim hover:text-cream"
          >
            {t('terms.back')}
          </Link>
          <div className="flex flex-wrap gap-2">
            <Pill tone="marquee">{LEGAL_CONFIG.docVersion}</Pill>
            <Pill tone="saved">{LEGAL_CONFIG.effectiveDate}</Pill>
          </div>
          <h1 className="font-display text-hero font-bold tracking-tight text-balance">
            {t('terms.heading')}
          </h1>
        </header>

        <ul className="grid gap-5 md:grid-cols-3">
          {PROMISES.map(({ key, sticker, shadow }) => (
            <li
              key={key}
              className={`flex flex-col gap-2 rounded-card border-3 border-ink bg-cream p-5 text-ink ${shadow}`}
            >
              <Sticker id={sticker} size="lg" />
              <h2 className="font-display text-lead font-black">{t(`terms.${key}.title`)}</h2>
              <p className="text-body">{t(`terms.${key}.body`)}</p>
            </li>
          ))}
        </ul>

        <Card variant="stage" className="flex flex-col gap-5 p-6">
          {clauses.map((c) => (
            <section key={c.t}>
              <h2 className="font-display text-lead font-extrabold text-marquee">{c.t}</h2>
              <p className="mt-1 text-body text-cream-dim">{c.b}</p>
            </section>
          ))}
          <ol className="flex list-decimal flex-col gap-2 border-t border-cream/10 pt-4 pl-6 text-small text-cream-dim marker:font-display marker:font-bold marker:text-marquee">
            {RULES.map((rule) => (
              <li key={rule}>{t(`terms.rules.${rule}`)}</li>
            ))}
          </ol>
          <p className="border-t border-cream/10 pt-3 text-caption text-cream-dim">
            {tg('growth.legal.termsContact')}
            <a
              href={`mailto:${LEGAL_CONFIG.supportEmail}`}
              className="font-bold text-marquee underline"
            >
              {LEGAL_CONFIG.supportEmail}
            </a>
          </p>
        </Card>

        <div className="flex flex-wrap gap-4">
          <Link
            href="/privacy"
            className="inline-flex min-h-11 items-center font-display text-label font-bold text-marquee underline"
          >
            {t('safety.privacyLink')}
          </Link>
          <Link
            href="/community-guidelines"
            className="inline-flex min-h-11 items-center font-display text-label font-bold text-cream-dim underline hover:text-cream"
          >
            {tg('growth.legal.guideTitle')}
          </Link>
          <Link
            href="/privacy/subprocessors"
            className="inline-flex min-h-11 items-center font-display text-label font-bold text-cream-dim underline hover:text-cream"
          >
            {tg('growth.legal.subTitle')}
          </Link>
        </div>
      </article>
    </StageFrame>
  )
}
