import {
  type CatalogListResponse,
  type CatalogSummaryItem,
  formatCompactNumber,
} from '@ep/contracts'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getAppLocale } from '../../app/i18n.ts'
import { readSessionSeen } from '../catalog/recommend.ts'
import { Shelf } from './Shelf.tsx'
import { StoryCard } from './StoryCard.tsx'

interface RankedResponse {
  viewerLocale: string
  country: string | null
  localCount: number
  globalCount: number
  items: Array<CatalogSummaryItem & { score: number; isCrossBorder: boolean }>
}

/**
 * Live 75% Local / 25% Cross-Border Viral Explore shelf powered by `/api/catalog/ranked`
 * (`feedRanker.ts` Wilson score + culture fit + seen rotation).
 */
export function GlobalBlendShelf({
  seasons,
  refreshKey = 0,
}: {
  seasons: CatalogListResponse['seasons']
  refreshKey?: number
}) {
  const { t, i18n } = useTranslation()
  const locale = getAppLocale()
  const [data, setData] = useState<RankedResponse | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    const seen = [...readSessionSeen()].slice(0, 60).join(',')
    const qs = new URLSearchParams({ locale, limit: '12', r: String(refreshKey) })
    if (seen) qs.set('seen', seen)
    fetch(`/api/catalog/ranked?${qs.toString()}`, {
      credentials: 'include',
      signal: controller.signal,
    })
      .then((res) => (res.ok ? (res.json() as Promise<RankedResponse>) : null))
      .then((json) => {
        if (json && json.items.length > 0) setData(json)
      })
      .catch(() => {
        // Non-blocking shelf: fail silently without showing fake placeholder items
      })
    return () => controller.abort()
  }, [locale, refreshKey])

  if (!data || data.items.length === 0) return null

  const countsLabel =
    data.globalCount > 0
      ? t('pages.explore.globalBlendHintCounts', {
          local: formatCompactNumber(data.localCount, i18n.language),
          global: formatCompactNumber(data.globalCount, i18n.language),
        })
      : t('pages.explore.globalBlendHint')

  return (
    <Shelf title={t('pages.explore.globalBlendTitle')} hint={countsLabel}>
      {data.items.map((item) => (
        <li key={item.id} className="relative">
          <StoryCard item={item} seasons={seasons} />
          {item.isCrossBorder && (
            <span className="pointer-events-none absolute right-2 top-2 rounded-pill bg-ink/85 px-2 py-0.5 font-mono text-caption font-bold text-marquee ring-1 ring-marquee/40">
              {t('pages.explore.globalBlendBadge')}
            </span>
          )}
        </li>
      ))}
    </Shelf>
  )
}
