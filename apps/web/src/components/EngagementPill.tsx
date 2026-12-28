import { useTranslation } from 'react-i18next'
import { resolveEngagementBadge } from '../lib/engagement.ts'

export function EngagementPill({ turns }: { turns: number | undefined }) {
  const { t } = useTranslation()
  const badge = resolveEngagementBadge(turns)
  if (!badge) return null

  if (badge.kind === 'new') {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-pill border border-marquee/40 bg-ink/80 px-2 py-0.5 font-display text-micro font-extrabold tracking-wide whitespace-nowrap text-marquee backdrop-blur-sm">
        <span aria-hidden="true">✦</span>
        {t('pages.catalog.newBadge')}
      </span>
    )
  }

  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-pill border border-cream/20 bg-ink/80 px-2 py-0.5 font-display text-micro font-extrabold whitespace-nowrap text-cream tabular-nums backdrop-blur-sm">
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        className="size-3.5 shrink-0 fill-current text-cream/90"
      >
        <path d="M8 2C4.13 2 1 4.69 1 8c0 1.38.55 2.65 1.47 3.66-.13.95-.59 1.79-1.15 2.34a.35.35 0 0 0 .25.6c1.54 0 2.86-.53 3.74-1.08.84.31 1.74.48 2.69.48 3.87 0 7-2.69 7-6s-3.13-6-7-6Z" />
      </svg>
      <span aria-hidden="true">{badge.label}</span>
      <span className="sr-only">{t('pages.catalog.turnsAria', { count: badge.count })}</span>
    </span>
  )
}
