import type { CatalogSummaryItem } from '@ep/contracts'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { pickLocale } from '../../components/StageLorePanels.tsx'
import { PosterLink } from '../../ui/PosterLink.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import { useByline } from '../creators/penNames.ts'
import { readSoloSave, SOLO_ENDINGS } from '../solo/soloSave.ts'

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
  const [found] = useState(() => readSoloSave(item.id).endings.length)

  return (
    <PosterLink
      href={`/stories/${item.id}`}
      title={pickLocale(i18n.language, item.titleTh, item.titleEn)}
      hook={pickLocale(i18n.language, item.hookTh, item.hookEn)}
      backdrop={item.primaryBackdropId}
      portrait={item.leadAssetId}
      line={pickLocale(i18n.language, item.leadLineTh, item.leadLineEn)}
      by={by}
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
      {found > 0 && (
        <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-pill bg-cream px-2 py-0.5 font-display text-caption font-bold text-ink">
          <Sticker id="sticker.star" size="xs" alt={t('endingFound', { ns: 'solo' })} />
          {found}/{SOLO_ENDINGS}
        </span>
      )}
    </PosterLink>
  )
}
