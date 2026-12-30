import { assetUrl, hasAsset } from '@ep/assets'
import { type CatalogSummaryItem, wordsOf } from '@ep/contracts'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { prefetchRoute } from '../../app/prefetch.ts'
import { EngagementPill } from '../../components/EngagementPill.tsx'
import { pickLocale } from '../../components/StageLorePanels.tsx'
import { ActorAvatar } from '../../stage/renderers/ActorAvatar.tsx'
import { plateForStagePreset } from '../../stage/renderers/stagePlates.ts'
import { PosterLink } from '../../ui/PosterLink.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import { CreatorFace } from '../creators/CreatorFace.tsx'
import { penNameOfStory, useByline } from '../creators/penNames.ts'
import { readSoloSave } from '../solo/soloSave.ts'
import { prefetchCatalogEpisode } from './catalogApi.ts'

const STAGE_POSTER_BG: Record<string, string> = {
  'backyard-fence': 'from-logic/55 via-saved/45 to-saved/80',
  'voxel-meadow': 'from-logic/65 via-saved/50 to-saved/85',
  'bank-vault': 'from-cream-dim/40 via-marquee/30 to-ink-soft',
  'toon-porch': 'from-drama/55 via-drama/30 to-chaos/60',
  'donut-street': 'from-ink via-logic/45 to-chaos/55',
  'cyber-alley': 'from-ink via-drama/45 to-logic/55',
  courtroom: 'from-ink-soft via-chaos/45 to-onair/45',
  dungeon: 'from-ink via-onair/35 to-chaos/45',
  'stage-arena': 'from-ink via-drama/45 to-marquee/40',
  cafe: 'from-ink-soft via-chaos/45 to-marquee/35',
}

const MANHWA_KICKER_TONE: Record<string, string> = {
  'manhwa-gold': 'text-marquee',
  'action-crimson': 'text-onair',
  'anime-sky': 'text-logic',
  'noir-mono': 'text-cream-dim',
  'romance-rose': 'text-drama',
}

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

  const title = pickLocale(i18n.language, item.titleTh, item.titleEn)
  const posterGradient =
    (item.stagePreset && STAGE_POSTER_BG[item.stagePreset]) || 'from-logic/45 via-ink-soft to-ink'
  const plateId = plateForStagePreset(item.stagePreset)
  const coverBackdrop =
    plateId ?? (hasAsset(item.primaryBackdropId) ? item.primaryBackdropId : undefined)
  const hasCustomVisual = Boolean(item.actorPreview && item.actorPreview.kind !== 'portrait')
  const isManhwaCover = Boolean(item.hasSaga || item.coverTypography)
  const manhwaPreset = item.coverTypography?.preset ?? 'manhwa-gold'
  const manhwaArt = isManhwaCover ? (
    <div className="absolute inset-0 overflow-hidden bg-ink">
      {hasAsset(item.primaryBackdropId) && (
        <img
          src={assetUrl(item.primaryBackdropId, 1024)}
          alt={title}
          loading="lazy"
          decoding="async"
          className="size-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-105"
        />
      )}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[44%] bg-gradient-to-t from-ink via-ink/80 to-transparent" />
      <div className="pointer-events-none absolute inset-x-2.5 bottom-8 z-10 flex flex-col gap-0.5 text-left">
        {item.coverTypography?.kicker && (
          <span
            className={`font-mono text-micro font-black tracking-widest uppercase drop-shadow ${
              MANHWA_KICKER_TONE[manhwaPreset] ?? 'text-marquee'
            }`}
          >
            {item.coverTypography.kicker}
          </span>
        )}
        <span className="line-clamp-2 font-display text-lead leading-tight font-black text-cream drop-shadow-md">
          {title}
        </span>
        {item.coverTypography?.subtitle && (
          <span className="line-clamp-1 text-micro text-cream/85 drop-shadow">
            {item.coverTypography.subtitle}
          </span>
        )}
      </div>
    </div>
  ) : undefined

  const visualArt =
    manhwaArt ??
    (hasCustomVisual ? (
      <div
        className={`absolute inset-0 flex items-end justify-center overflow-hidden bg-gradient-to-b ${posterGradient}`}
      >
        {coverBackdrop && (
          <img
            src={assetUrl(coverBackdrop, 512)}
            alt=""
            loading="lazy"
            decoding="async"
            className="absolute inset-0 size-full object-cover brightness-80 transition-transform duration-300 ease-out group-hover:scale-105"
          />
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-ink/80 via-ink/25 to-transparent" />
        <ActorAvatar
          visual={item.actorPreview}
          portrait={item.leadAssetId}
          alt={title}
          pose="neutral"
          className="relative z-1 h-[82%] w-[86%] object-contain object-bottom drop-shadow-md transition-transform duration-200 ease-out group-hover:scale-105"
        />
      </div>
    ) : undefined)

  const modePill = item.modeLabel ? t(`pages.explore.mode.${item.modeLabel}`) : null
  const stylePill =
    item.visualStyle && item.visualStyle !== 'portrait'
      ? t(`pages.explore.style.${item.visualStyle}`)
      : null

  return (
    <PosterLink
      href={`/stories/${item.id}`}
      onIntent={onIntent}
      title={title}
      hook={pickLocale(i18n.language, item.hookTh, item.hookEn)}
      backdrop={item.primaryBackdropId}
      portrait={item.leadAssetId}
      visualArt={visualArt}
      line={wordsOf(pickLocale(i18n.language, item.leadLineTh, item.leadLineEn))}
      by={by}
      face={pen && <CreatorFace face={pen.face} className="size-6" />}
    >
      {rank && (
        <span className="absolute top-0 left-0 min-w-12 rounded-br-card bg-marquee px-3 py-0.5 text-center font-display text-heading font-black text-ink italic tabular-nums">
          {rank}
        </span>
      )}
      {/* Manhwa/Saga covers keep only one clean top pill so hero faces stay 100% unobstructed. */}
      {isManhwaCover ? (
        <div className="pointer-events-none absolute top-2 left-2 z-10">
          <span className="rounded-pill border border-marquee/60 bg-ink/85 px-2.5 py-0.5 font-display text-micro font-black text-marquee backdrop-blur-xs">
            {item.coverTypography?.badge ??
              t('saga.badge', { ns: 'solo', count: item.eventNodeCount ?? 60 })}
          </span>
        </div>
      ) : (
        (hasTopBadges || modePill || stylePill) && (
          <div className="pointer-events-none absolute inset-x-2 top-2 flex flex-wrap items-start justify-between gap-1">
            <div className="flex min-w-0 flex-wrap gap-1">
              {modePill ? (
                <span className="rounded-sm bg-ink/85 px-2 py-0.5 font-display text-caption font-extrabold text-marquee ring-1 ring-marquee/50 backdrop-blur-xs">
                  {modePill}
                </span>
              ) : (
                seasonLabel && (
                  <span
                    className={`min-w-0 truncate rounded-sm px-2 py-0.5 font-display text-caption font-extrabold max-sm:hidden ${accent}`}
                  >
                    {seasonLabel}
                  </span>
                )
              )}
              {stylePill && (
                <span className="rounded-sm bg-ink/80 px-1.5 py-0.5 font-display text-micro font-bold text-cream backdrop-blur-xs">
                  {stylePill}
                </span>
              )}
            </div>
            {item.part && (
              <span className="ml-auto shrink-0 rounded-sm bg-onair px-2 py-0.5 font-display text-caption font-black whitespace-nowrap text-cream italic">
                {t('parts.number', { ns: 'solo', number: item.part.number })}
              </span>
            )}
          </div>
        )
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
