import { assetUrl, hasAsset } from '@ep/assets'
import type { WeeklyPromptView } from '@ep/contracts'
import { resolveBcp47 } from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { buttonClass } from '../../ui/Button.tsx'
import { Pill } from '../../ui/Pill.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import { fetchWeeklyPrompt } from '../solo/extrasApi.ts'

export function WeeklyPromptBanner() {
  const { t, i18n } = useTranslation('solo')
  const locale = normalizeLocale(i18n.language)
  const [prompt, setPrompt] = useState<WeeklyPromptView | null>(null)

  useEffect(() => {
    let active = true
    fetchWeeklyPrompt(locale)
      .then((view) => active && setPrompt(view))
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [locale])

  if (!prompt) return null
  const endsDate = new Date(prompt.endsAt).toLocaleDateString(resolveBcp47(i18n.language), {
    day: 'numeric',
    month: 'short',
  })

  return (
    <section
      aria-labelledby="weekly-prompt-heading"
      className="flex flex-col gap-4 rounded-card border-3 border-marquee bg-ink-soft p-5 shadow-stage"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Sticker id="sticker.sparkles" size="sm" />
            <Pill tone="marquee">{t('weekly.badge')}</Pill>
            <Pill>{t('weekly.ends', { date: endsDate })}</Pill>
          </div>
          <h2
            id="weekly-prompt-heading"
            className="font-display text-heading font-black text-cream italic"
          >
            {keepThaiWords(prompt.title)}
          </h2>
          <p className="max-w-2xl text-body text-cream-dim">{keepThaiWords(prompt.brief)}</p>
        </div>
        <Link
          href={`/create/new?promptWeek=${encodeURIComponent(prompt.week)}&genre=${encodeURIComponent(prompt.suggestedGenre)}&mood=${encodeURIComponent(prompt.suggestedMood)}`}
          className={buttonClass('primary', 'lg')}
        >
          {t('weekly.writeCta')}
        </Link>
      </div>

      <div className="flex flex-col gap-2 border-t border-cream/15 pt-3">
        <h3 className="font-display text-caption font-bold text-cream-dim">
          {t('weekly.rankHeading')}
        </h3>
        {prompt.entries.length === 0 ? (
          <p className="text-small text-cream-dim">{t('weekly.empty')}</p>
        ) : (
          <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {prompt.entries.slice(0, 6).map((entry, idx) => (
              <li
                key={entry.slug}
                className="flex items-center gap-3 rounded-md border-2 border-cream/15 bg-ink p-3"
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-pill bg-marquee font-display text-label font-black text-ink">
                  {idx + 1}
                </span>
                {hasAsset(entry.backdrop) && (
                  <img
                    src={assetUrl(entry.backdrop, 512)}
                    alt=""
                    className="h-12 w-16 shrink-0 rounded-sm object-cover"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-label font-bold text-cream">
                    {keepThaiWords(entry.title)}
                  </p>
                  <p className="text-caption text-cream-dim tabular-nums">
                    {t('weekly.plays', { count: entry.plays })} ·{' '}
                    {t('weekly.hearts', { count: entry.hearts })}
                  </p>
                </div>
                <Link href={`/s/${entry.slug}`} className={buttonClass('secondary', 'sm')}>
                  {t('weekly.playCta')}
                </Link>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  )
}
