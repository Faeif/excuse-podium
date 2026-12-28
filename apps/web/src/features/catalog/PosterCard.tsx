import { type CatalogSummaryItem, wordsOf } from '@ep/contracts'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { prefetchRoute } from '../../app/prefetch.ts'
import { pickLocale } from '../../components/StageLorePanels.tsx'
import { PosterLink } from '../../ui/PosterLink.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import { CreatorFace } from '../creators/CreatorFace.tsx'
import { penNameOfStory, useByline } from '../creators/penNames.ts'
import { readSoloSave } from '../solo/soloSave.ts'
import { prefetchCatalogEpisode } from './catalogApi.ts'

interface PosterCardProps {
  item: CatalogSummaryItem
  seasonLabel: string
  accent: string
  /** Its place among the most played ones. */
  rank?: number | undefined
}

export function PosterCard({ item, seasonLabel, accent, rank }: PosterCardProps) {
  const { t, i18n } = useTranslation()
  const by = useByline(item.id)
  const pen = penNameOfStory(item.id)
  const [found] = useState(() => readSoloSave(item.id).endings.length)
  const onIntent = useCallback(() => {
    prefetchRoute(`/stories/${item.id}`)
    prefetchCatalogEpisode(item.id)
  }, [item.id])

  return (
    <PosterLink
      href={`/stories/${item.id}`}
      onIntent={onIntent}
      title={pickLocale(i18n.language, item.titleTh, item.titleEn)}
      hook={pickLocale(i18n.language, item.hookTh, item.hookEn)}
      backdrop={item.primaryBackdropId}
      portrait={item.leadAssetId}
      line={wordsOf(pickLocale(i18n.language, item.leadLineTh, item.leadLineEn))}
      by={by}
      face={pen && <CreatorFace face={pen.face} className="size-6" />}
    >
      {rank && (
        <span className="absolute top-0 left-0 min-w-12 rounded-br-card bg-marquee px-3 py-0.5 text-center font-display text-heading font-black text-ink italic tabular-nums">
          {rank}
        </span>
      )}
      {seasonLabel && !rank && (
        <span
          className={`absolute top-2 left-2 max-w-[calc(100%-1rem)] truncate rounded-sm px-2 py-0.5 font-display text-caption font-extrabold max-sm:hidden ${accent}`}
        >
          {seasonLabel}
        </span>
      )}
      {item.part && !rank && (
        <span className="absolute top-2 right-2 rounded-sm bg-onair px-2 py-0.5 font-display text-caption font-black text-cream italic">
          {t('parts.number', { ns: 'solo', number: item.part.number })}
        </span>
      )}
      {found > 0 && (
        <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-pill bg-cream px-2 py-0.5 font-display text-caption font-bold text-ink">
          <Sticker id="sticker.star" size="xs" alt={t('endingFound', { ns: 'solo' })} />
          {Math.min(found, item.endingCount)}/{item.endingCount}
        </span>
      )}
    </PosterLink>
  )
}
