import { type CatalogSummaryItem, wordsOf } from '@ep/contracts'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { prefetchRoute } from '../../app/prefetch.ts'
import { EngagementPill } from '../../components/EngagementPill.tsx'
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
  const hasTopBadges = !rank && Boolean(seasonLabel || item.part)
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
      {/* Single flex overlay row guarantees season genre and part badge never collide at any width. */}
      {hasTopBadges && (
        <div className="pointer-events-none absolute inset-x-2 top-2 flex items-start justify-between gap-1.5">
          {seasonLabel ? (
            <span
              className={`min-w-0 truncate rounded-sm px-2 py-0.5 font-display text-caption font-extrabold max-sm:hidden ${accent}`}
            >
              {seasonLabel}
            </span>
          ) : (
            <span />
          )}
          {item.part && (
            <span className="ml-auto shrink-0 rounded-sm bg-onair px-2 py-0.5 font-display text-caption font-black whitespace-nowrap text-cream italic">
              {t('parts.number', { ns: 'solo', number: item.part.number })}
            </span>
          )}
        </div>
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-ink/90 via-ink/35 to-transparent"
      />
      <div className="pointer-events-none absolute inset-x-2 bottom-2 flex items-end justify-between gap-1.5">
        {found > 0 ? (
          <span className="inline-flex min-w-0 items-center gap-1 rounded-pill bg-cream px-2 py-0.5 font-display text-caption font-bold text-ink tabular-nums">
            <Sticker id="sticker.star" size="xs" alt={t('endingFound', { ns: 'solo' })} />
            {Math.min(found, item.endingCount)}/{item.endingCount}
          </span>
        ) : (
          <span />
        )}
        <EngagementPill turns={item.turns} />
      </div>
    </PosterLink>
  )
}
