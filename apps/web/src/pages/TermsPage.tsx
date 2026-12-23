import type { AssetId } from '@ep/assets'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { StageFrame } from '../ui/StageFrame.tsx'
import { Sticker } from '../ui/Sticker.tsx'

const PROMISES = [
  { key: 'fun', sticker: 'sticker.party', shadow: 'shadow-offset-saved' },
  { key: 'yours', sticker: 'sticker.pencil', shadow: 'shadow-offset-marquee' },
  { key: 'score', sticker: 'sticker.robot', shadow: 'shadow-offset-onair' },
] as const satisfies readonly { key: string; sticker: AssetId; shadow: string }[]
const RULES = ['host', 'people', 'voice', 'coins', 'change'] as const

export function TermsPage() {
  const { t } = useTranslation('settings')
  return (
    <StageFrame>
      <article className="mx-auto flex max-w-4xl flex-col gap-6">
        <header>
          <Link
            href="/settings?tab=about"
            className="inline-flex min-h-11 items-center font-display text-label font-bold text-cream-dim hover:text-cream"
          >
            {t('terms.back')}
          </Link>
          <h1 className="font-display text-hero font-black text-balance italic">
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
        <ol className="flex list-decimal flex-col gap-3 pl-6 text-body text-cream-dim marker:font-display marker:font-bold marker:text-marquee">
          {RULES.map((rule) => (
            <li key={rule}>{t(`terms.rules.${rule}`)}</li>
          ))}
        </ol>
        <Link
          href="/privacy"
          className="inline-flex min-h-11 items-center self-start font-display text-label font-bold text-marquee underline"
        >
          {t('safety.privacyLink')}
        </Link>
      </article>
    </StageFrame>
  )
}
