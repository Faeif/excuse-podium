import { assetUrl, hasAsset } from '@ep/assets'
import type { CatalogSummaryItem } from '@ep/contracts'
import { motion } from 'motion/react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { pickLocale } from '../../components/StageLorePanels.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import { readSoloSave, SOLO_ENDINGS } from '../solo/soloSave.ts'

const MotionLink = motion.create(Link)

interface PosterCardProps {
  item: CatalogSummaryItem
  seasonLabel: string
  accent: string
}

export function PosterCard({ item, seasonLabel, accent }: PosterCardProps) {
  const { t, i18n } = useTranslation()
  const title = pickLocale(i18n.language, item.titleTh, item.titleEn)
  const [found] = useState(() => readSoloSave(item.id).endings.length)

  return (
    <MotionLink
      href={`/stories/${item.id}`}
      initial="rest"
      animate="rest"
      whileHover="lift"
      whileFocus="lift"
      whileTap={{ scale: 0.97 }}
      variants={{ rest: { y: 0 }, lift: { y: -6 } }}
      transition={{ type: 'spring', stiffness: 380, damping: 22 }}
      className="group flex flex-col gap-2 rounded-card focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-cream"
    >
      <div className="relative aspect-[3/4] overflow-hidden rounded-card border-2 border-cream/15 bg-ink-soft transition-colors group-hover:border-marquee">
        {hasAsset(item.primaryBackdropId) && (
          <img
            src={assetUrl(item.primaryBackdropId, 512)}
            alt=""
            loading="lazy"
            className="absolute inset-0 size-full object-cover brightness-75"
          />
        )}
        {hasAsset(item.leadAssetId) && (
          <motion.img
            src={assetUrl(item.leadAssetId, 512)}
            alt=""
            loading="lazy"
            variants={{ rest: { scale: 1 }, lift: { scale: 1.06 } }}
            className="absolute inset-x-0 bottom-0 mx-auto h-[88%] origin-bottom object-contain"
          />
        )}
        <span
          className={`absolute top-2 left-2 max-w-[calc(100%-1rem)] truncate rounded-sm px-2 py-0.5 font-display text-caption font-extrabold max-sm:hidden ${accent}`}
        >
          {seasonLabel}
        </span>
        {found > 0 && (
          <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-pill bg-cream px-2 py-0.5 font-display text-caption font-bold text-ink">
            <Sticker id="sticker.star" size="xs" alt={t('endingFound', { ns: 'solo' })} />
            {found}/{SOLO_ENDINGS}
          </span>
        )}
        <span className="absolute right-2 bottom-2 rounded-pill bg-ink/80 px-2 py-0.5 font-display text-caption font-bold text-cream">
          {t('pages.catalog.minutes', { count: item.estimatedMinutes })}
        </span>
      </div>
      <h3 className="font-display text-label font-bold text-balance text-cream">{title}</h3>
      <p className="line-clamp-2 text-caption text-cream-dim max-sm:hidden">
        {pickLocale(i18n.language, item.hookTh, item.hookEn)}
      </p>
    </MotionLink>
  )
}
