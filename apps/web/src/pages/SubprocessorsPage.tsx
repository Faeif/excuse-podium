import { LEGAL_CONFIG, LEGAL_SUBPROCESSORS } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { Card, Pill, StageFrame } from '../ui/index.ts'

export function SubprocessorsPage() {
  const { t } = useTranslation()

  return (
    <StageFrame>
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        <header className="flex flex-col gap-2">
          <Link
            href="/privacy"
            className="inline-flex min-h-10 items-center self-start font-display text-label font-bold text-cream-dim hover:text-cream"
          >
            {t('growth.legal.backPrivacy')}
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone="saved">
              {t('growth.legal.updated', { date: LEGAL_CONFIG.effectiveDate })}
            </Pill>
            <Pill tone="marquee">{LEGAL_CONFIG.docVersion}</Pill>
          </div>
          <h1 className="font-display text-display font-bold tracking-tight text-cream">
            {t('growth.legal.subTitle')}
          </h1>
          <p className="text-body text-cream-dim">{t('growth.legal.subDesc')}</p>
        </header>

        <Card variant="stage" className="overflow-x-auto p-4 sm:p-6">
          <table className="w-full min-w-160 border-collapse text-left text-small">
            <thead>
              <tr className="border-b border-cream/15 font-display text-caption text-marquee uppercase">
                <th className="py-3 pr-4">{t('growth.legal.subProvider')}</th>
                <th className="py-3 pr-4">{t('growth.legal.subRegion')}</th>
                <th className="py-3 pr-4">{t('growth.legal.subData')}</th>
                <th className="py-3 pr-4">{t('growth.legal.subPurpose')}</th>
                <th className="py-3">{t('growth.legal.subNoTrain')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cream/10 text-cream-dim">
              {LEGAL_SUBPROCESSORS.map((vendor) => (
                <tr key={vendor.name}>
                  <td className="py-3.5 pr-4 font-display font-bold text-cream">{vendor.name}</td>
                  <td className="py-3.5 pr-4">{vendor.region}</td>
                  <td className="py-3.5 pr-4">{vendor.dataProcessed}</td>
                  <td className="py-3.5 pr-4">{vendor.purpose}</td>
                  <td className="py-3.5">
                    <span className="inline-flex items-center whitespace-nowrap rounded-pill bg-saved/20 px-2.5 py-0.5 font-mono text-micro font-bold text-saved">
                      {vendor.zeroTraining ? '✓ YES' : 'NO'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <p className="text-caption text-cream-dim">
          {t('growth.legal.dpoLabel')}
          <a href={`mailto:${LEGAL_CONFIG.dpoEmail}`} className="font-bold text-marquee underline">
            {LEGAL_CONFIG.dpoEmail}
          </a>
        </p>
      </div>
    </StageFrame>
  )
}
