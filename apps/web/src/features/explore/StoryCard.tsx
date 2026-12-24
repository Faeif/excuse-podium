import type { CatalogListResponse, CatalogSummaryItem } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { pickLocale } from '../../components/StageLorePanels.tsx'
import { ACCENT_TAG } from '../catalog/catalogApi.ts'
import { PosterCard } from '../catalog/PosterCard.tsx'

export function StoryCard({
  item,
  seasons,
  rank,
}: {
  item: CatalogSummaryItem
  /** Left out where every card is of the same genre. */
  seasons?: CatalogListResponse['seasons']
  rank?: number
}) {
  const { i18n } = useTranslation()
  const season = seasons?.find(({ id }) => id === item.seasonId)
  return (
    <PosterCard
      item={item}
      seasonLabel={season ? pickLocale(i18n.language, season.titleTh, season.titleEn) : ''}
      rank={rank}
      accent={ACCENT_TAG[season?.accentTone ?? 'marquee']}
    />
  )
}
