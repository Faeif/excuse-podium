import { LEGAL_CONFIG } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { Card, Pill, StageFrame } from '../ui/index.ts'

export function CommunityGuidelinesPage() {
  const { t } = useTranslation()
  const rules = t('growth.legal.guideRules', { returnObjects: true }) as Array<{
    t: string
    b: string
  }>

  return (
    <StageFrame>
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <header className="flex flex-col gap-2">
          <Link
            href="/terms"
            className="inline-flex min-h-10 items-center self-start font-display text-label font-bold text-cream-dim hover:text-cream"
          >
            {t('growth.legal.backTerms')}
          </Link>
          <Pill tone="marquee">{t('growth.legal.guideBadge')}</Pill>
          <h1 className="font-display text-display font-bold tracking-tight text-cream">
            {t('growth.legal.guideTitle')}
          </h1>
          <p className="text-body text-cream-dim">
            {t('growth.legal.guideSub', {
              ver: LEGAL_CONFIG.docVersion,
              hours: LEGAL_CONFIG.reportSlaHours,
            })}
          </p>
        </header>

        <Card variant="stage" className="flex flex-col gap-5 p-6">
          {rules.map((rule) => (
            <section key={rule.t} className="border-l-3 border-marquee pl-4">
              <h2 className="font-display text-lead font-extrabold text-cream">{rule.t}</h2>
              <p className="mt-1 text-body text-cream-dim">{rule.b}</p>
            </section>
          ))}
          <div className="border-t border-cream/10 pt-4 text-small text-cream-dim">
            {t('growth.legal.guideReport')}
            <a
              href={`mailto:${LEGAL_CONFIG.supportEmail}`}
              className="font-bold text-marquee underline"
            >
              {LEGAL_CONFIG.supportEmail}
            </a>
          </div>
        </Card>
      </div>
    </StageFrame>
  )
}
