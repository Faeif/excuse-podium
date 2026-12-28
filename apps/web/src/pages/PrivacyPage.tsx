import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { Button, Card, Pill, StageFrame } from '../ui/index.ts'

export function PrivacyPage() {
  const { t } = useTranslation()

  return (
    <StageFrame>
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <div>
          <Pill tone="saved">{t('pages.privacy.badge')}</Pill>
          <h1 className="mt-2 font-display text-display font-black italic text-cream">
            {t('pages.privacy.heading')}
          </h1>
        </div>

        <Card variant="stage" className="flex flex-col gap-4 p-6">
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

          <div className="pt-2">
            <Link href="/">
              <Button variant="secondary">{t('common.backHome')}</Button>
            </Link>
          </div>
        </Card>
      </div>
    </StageFrame>
  )
}
