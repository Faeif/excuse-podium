import { assetUrl, hasAsset } from '@ep/assets'
import type { CatalogListResponse, CatalogSummaryItem } from '@ep/contracts'
import { motion } from 'motion/react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { pickLocale } from '../components/StageLorePanels.tsx'
import { ACCENT_TAG } from '../features/catalog/catalogApi.ts'
import { useCatalog } from '../features/catalog/useCatalog.ts'
import { shelvesOf } from '../features/explore/shelves.ts'
import { useGrowingList } from '../features/explore/useGrowingList.ts'
import { readSoloSave } from '../features/solo/soloSave.ts'
import { keepThaiWords } from '../lib/thaiWrap.ts'
import { Bone, Bones } from '../ui/Bones.tsx'
import { Button, buttonClass } from '../ui/index.ts'

const SPRING = { type: 'spring', stiffness: 220, damping: 20 } as const

/** One story at a time over the whole screen. Somebody in it talks first; answering starts it. */
export function SwipePage() {
  const { t } = useTranslation()
  const { catalog, status, retry } = useCatalog()
  return (
    <main className="relative h-dvh bg-ink text-cream">
      <Link
        href="/episodes"
        aria-label={t('pages.explore.swipe.close')}
        className="absolute top-[max(0.75rem,env(safe-area-inset-top))] left-3 z-20 flex size-11 items-center justify-center rounded-pill bg-ink/80 font-display text-title focus-visible:outline-3 focus-visible:outline-cream"
      >
        ×
      </Link>
      <h1 className="sr-only">{t('pages.explore.swipe.heading')}</h1>
      {status === 'loading' && (
        <Bones label={t('pages.catalog.loading')} className="flex h-full p-3">
          <Bone className="flex-1 rounded-card" />
        </Bones>
      )}
      {status === 'error' && (
        <div role="alert" className="flex h-full flex-col items-center justify-center gap-4">
          <p>{t('pages.catalog.error')}</p>
          <Button onClick={retry}>{t('retry', { ns: 'solo' })}</Button>
        </div>
      )}
      {catalog && <Reel catalog={catalog} />}
    </main>
  )
}

/** The same order for the whole visit, so coming back from a story shows no surprises. */
const SEED = Date.now()

function Reel({ catalog }: { catalog: CatalogListResponse }) {
  const stories = useMemo(() => shelvesOf(catalog, readSoloSave, SEED).all, [catalog])
  const { shown, end, goOn, asks } = useGrowingList(stories.length)
  const { t } = useTranslation()
  return (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: the arrow keys scroll it
    <div tabIndex={0} className="h-full snap-y snap-mandatory overflow-y-auto overscroll-contain">
      {stories.slice(0, shown).map((story) => (
        <Slide
          key={story.id}
          story={story}
          season={catalog.seasons.find(({ id }) => id === story.seasonId)}
        />
      ))}
      <div ref={end} />
      {asks && (
        <div className="flex h-full snap-start items-center justify-center">
          <Button onClick={goOn}>
            {t('pages.catalog.showMore', { count: stories.length - shown })}
          </Button>
        </div>
      )}
    </div>
  )
}

function Slide({
  story,
  season,
}: {
  story: CatalogSummaryItem
  season: CatalogListResponse['seasons'][number] | undefined
}) {
  const { t, i18n } = useTranslation()
  const say = (th: string, en: string) => keepThaiWords(pickLocale(i18n.language, th, en))
  const { id, primaryBackdropId: place, leadAssetId: lead } = story
  return (
    <article className="relative isolate flex h-dvh snap-start snap-always flex-col justify-end overflow-clip">
      {hasAsset(place) && (
        <img
          src={assetUrl(place, 1024)}
          alt=""
          loading="lazy"
          className="absolute inset-0 -z-20 size-full object-cover"
        />
      )}
      {hasAsset(lead) && (
        <motion.img
          src={assetUrl(lead, 1024)}
          alt=""
          loading="lazy"
          initial={{ y: 80, scale: 0.9, opacity: 0 }}
          whileInView={{ y: 0, scale: 1, opacity: 1 }}
          viewport={{ amount: 0.4 }}
          transition={SPRING}
          className="absolute inset-x-0 bottom-[22%] -z-10 mx-auto h-[62%] object-contain object-bottom"
        />
      )}
      <div className="absolute inset-x-0 bottom-0 -z-10 h-3/5 bg-gradient-to-t from-ink via-ink/85 to-transparent" />
      <motion.p
        initial={{ scale: 0.5, opacity: 0 }}
        whileInView={{ scale: 1, opacity: 1 }}
        viewport={{ amount: 0.6 }}
        transition={{ ...SPRING, delay: 0.3 }}
        className="absolute top-[max(4.5rem,env(safe-area-inset-top))] left-1/2 w-max max-w-[86%] origin-bottom -translate-x-1/2 rounded-lg border-3 border-ink bg-cream px-4 py-3 text-center font-display text-lead font-black text-balance text-ink sm:max-w-md"
      >
        {say(story.leadLineTh, story.leadLineEn)}
      </motion.p>
      <div className="mx-auto flex w-full max-w-xl flex-col items-start gap-3 p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {season && (
          <span
            className={`rounded-sm px-2 py-0.5 font-display text-caption font-extrabold ${ACCENT_TAG[season.accentTone]}`}
          >
            {say(season.titleTh, season.titleEn)}
          </span>
        )}
        <h2 className="font-display text-heading font-black text-balance italic">
          {say(story.titleTh, story.titleEn)}
        </h2>
        <p className="line-clamp-3 text-body text-cream">{say(story.hookTh, story.hookEn)}</p>
        <div className="flex w-full gap-3">
          <Link href={`/stories/${id}/play`} className={`${buttonClass('primary', 'lg')} flex-1`}>
            {t('pages.explore.swipe.answer')}
          </Link>
          <Link href={`/stories/${id}`} className={buttonClass('secondary', 'lg')}>
            {t('pages.explore.swipe.details')}
          </Link>
        </div>
      </div>
    </article>
  )
}
