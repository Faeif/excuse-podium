import { LEGAL_CONFIG, LEGAL_RETENTION_ROWS } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { Button, Card, Pill, StageFrame } from '../ui/index.ts'

export function PrivacyPage() {
  const { t } = useTranslation()

  return (
    <StageFrame>
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            <Pill tone="saved">{t('pages.privacy.badge')}</Pill>
            <Pill tone="marquee">{LEGAL_CONFIG.docVersion}</Pill>
          </div>
          <h1 className="font-display text-display font-bold tracking-tight text-cream">
            {t('pages.privacy.heading')}
          </h1>
          <p className="text-caption text-cream-dim">
            {t('growth.legal.controller', {
              entity: LEGAL_CONFIG.entityName,
              date: LEGAL_CONFIG.effectiveDate,
            })}
          </p>
        </div>

        <Card variant="stage" className="flex flex-col gap-5 p-6">
          <section>
            <h2 className="font-display text-lead font-extrabold text-marquee">
              {t('pages.privacy.s1Title')}
            </h2>
            <p className="mt-1 text-body text-cream-dim">{t('pages.privacy.s1Body')}</p>
          </section>
          <section>
            <h2 className="font-display text-lead font-extrabold text-marquee">
              {t('pages.privacy.s2Title')}
            </h2>
            <p className="mt-1 text-body text-cream-dim">{t('pages.privacy.s2Body')}</p>
          </section>
          <section>
            <h2 className="font-display text-lead font-extrabold text-marquee">
              {t('pages.privacy.s3Title')}
            </h2>
            <p className="mt-1 text-body text-cream-dim">{t('pages.privacy.s3Body')}</p>
          </section>
          <section>
            <h2 className="font-display text-lead font-extrabold text-marquee">
              {t('pages.privacy.s4Title')}
            </h2>
            <p className="mt-1 text-body text-cream-dim">{t('pages.privacy.s4Body')}</p>
          </section>

          <section className="border-t border-cream/10 pt-4">
            <h2 className="font-display text-lead font-extrabold text-marquee">
              {t('growth.legal.retentionHeading')}
            </h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-116 border-collapse text-left text-small">
                <thead>
                  <tr className="border-b border-cream/15 font-display text-caption text-cream-dim">
                    <th className="py-2 pr-3">{t('growth.legal.colCategory')}</th>
                    <th className="py-2 pr-3">{t('growth.legal.colPeriod')}</th>
                    <th className="py-2">{t('growth.legal.colBasis')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cream/10 text-cream-dim">
                  {LEGAL_RETENTION_ROWS.map((row) => (
                    <tr key={row.id}>
                      <td className="py-2.5 pr-3 font-medium text-cream">
                        {t(`growth.legal.retention.${row.id}`)}
                      </td>
                      <td className="py-2.5 pr-3">{row.period}</td>
                      <td className="py-2.5">{row.basis}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="border-t border-cream/10 pt-4">
            <h2 className="font-display text-lead font-extrabold text-marquee">
              {t('growth.legal.cookiesTitle')}
            </h2>
            <p className="mt-1 text-body text-cream-dim">{t('growth.legal.cookiesBody')}</p>
          </section>

          <section className="border-t border-cream/10 pt-4 text-small text-cream-dim">
            <p>
              {t('growth.legal.dpoLabel')}
              <a
                href={`mailto:${LEGAL_CONFIG.dpoEmail}`}
                className="font-bold text-marquee underline"
              >
                {LEGAL_CONFIG.dpoEmail}
              </a>
            </p>
          </section>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link href="/">
              <Button variant="secondary">{t('common.backHome')}</Button>
            </Link>
            <Link
              href="/privacy/subprocessors"
              className="inline-flex min-h-10 items-center font-display text-label font-bold text-marquee underline"
            >
              {t('growth.legal.viewSub')}
            </Link>
          </div>
        </Card>
      </div>
    </StageFrame>
  )
}
