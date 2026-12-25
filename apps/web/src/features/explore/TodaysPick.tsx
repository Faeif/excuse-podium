import { assetSrcSet, assetUrl, hasAsset } from '@ep/assets'
import type { CatalogSummaryItem } from '@ep/contracts'
import { motion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { pickLocale } from '../../components/StageLorePanels.tsx'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { Pill } from '../../ui/Pill.tsx'
import { useByline } from '../creators/penNames.ts'

const SPRING = { type: 'spring', stiffness: 260, damping: 20 } as const

/** One story to start with right now. Its main character walks on and speaks first. */
export function TodaysPick({
  item,
  genre,
  onShuffle,
}: {
  item: CatalogSummaryItem
  genre: string
  onShuffle: () => void
}) {
  const { t, i18n } = useTranslation()
  const say = (th: string, en: string) => keepThaiWords(pickLocale(i18n.language, th, en))
  const by = useByline(item.id)
  const { id, primaryBackdropId: place, leadAssetId: lead } = item
  return (
    <section
      key={id}
      aria-labelledby="todays-pick"
      className="relative isolate grid min-h-72 overflow-hidden rounded-card border-3 border-marquee shadow-offset-onair sm:grid-cols-[1.25fr_1fr]"
    >
      {hasAsset(place) && (
        <img
          src={assetUrl(place, 1536)}
          srcSet={assetSrcSet(place)}
          sizes="(min-width: 1024px) 75vw, 100vw"
          alt=""
          fetchPriority="high"
          className="absolute inset-0 -z-10 size-full object-cover"
        />
      )}
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-ink via-ink/80 to-ink/20 sm:bg-gradient-to-r sm:from-ink sm:via-ink/75 sm:to-transparent" />
      <div className="flex flex-col items-start justify-center gap-3 p-5 max-sm:order-2 sm:p-8">
        <Pill tone="marquee">{genre}</Pill>
        <h2
          id="todays-pick"
          className="font-display text-heading font-black text-balance text-cream italic sm:text-display"
        >
          {say(item.titleTh, item.titleEn)}
        </h2>
        <p className="-mt-1 text-label font-bold text-marquee">{by}</p>
        <p className="line-clamp-2 max-w-xl text-body text-cream">
          {say(item.hookTh, item.hookEn)}
        </p>
        <div className="flex flex-wrap gap-3 max-sm:w-full">
          <Link
            href={`/stories/${id}/play`}
            className={`${buttonClass('primary', 'lg')} whitespace-nowrap max-sm:flex-1`}
          >
            {t('pages.explore.playNow')}
          </Link>
          <Button variant="secondary" size="lg" onClick={onShuffle}>
            {t('pages.explore.shuffle')}
          </Button>
        </div>
      </div>
      <div className="relative h-48 sm:h-auto">
        {hasAsset(lead) && (
          <motion.img
            src={assetUrl(lead, 1024)}
            alt=""
            initial={{ x: 60, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={SPRING}
            className="absolute right-0 bottom-0 h-[96%] object-contain object-bottom sm:inset-x-0 sm:mx-auto"
          />
        )}
        <motion.p
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ ...SPRING, delay: 0.25 }}
          className="absolute top-4 left-4 max-w-[48%] origin-bottom-right sm:max-w-56 rounded-lg border-3 border-ink bg-cream px-3 py-2 font-display text-label font-bold text-balance text-ink sm:-left-10"
        >
          {say(item.leadLineTh, item.leadLineEn)}
        </motion.p>
      </div>
    </section>
  )
}
