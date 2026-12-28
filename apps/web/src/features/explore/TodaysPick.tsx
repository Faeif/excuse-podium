import { assetSrcSet, assetUrl, hasAsset } from '@ep/assets'
import { type CatalogSummaryItem, wordsOf } from '@ep/contracts'
import { motion } from 'motion/react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'wouter'
import { pickLocale } from '../../components/StageLorePanels.tsx'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { Input } from '../../ui/Field.tsx'
import { Pill } from '../../ui/Pill.tsx'
import { fetchCatalogEpisode } from '../catalog/catalogApi.ts'
import { useByline } from '../creators/penNames.ts'
import { useLoaded } from '../creators/useLoaded.ts'
import { keepFirstWords } from '../solo/firstWords.ts'

const FIRST_WORDS = 200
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
  const [episode] = useLoaded(() => fetchCatalogEpisode(id), id)
  // What the story opens with, so an answer typed here is an answer to it.
  const opening = episode && episode !== 'failed' ? episode.chapters[0] : undefined
  const { leadLineTh, leadLineEn } = opening ?? item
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
        <div className="flex flex-wrap gap-2">
          <Pill tone="marquee">{genre}</Pill>
          <Pill>{t('pages.explore.minutes', { count: item.minutes })}</Pill>
        </div>
        <h2
          id="todays-pick"
          className="font-display text-heading font-black text-balance text-cream italic sm:text-display"
        >
          {say(item.titleTh, item.titleEn)}
        </h2>
        <p className="-mt-1 text-label font-bold text-marquee">{by}</p>
        <p className="line-clamp-2 max-w-xl text-body text-cream max-sm:hidden">
          {say(item.hookTh, item.hookEn)}
        </p>
        <TryAnswer
          key={id}
          story={id}
          name={say(item.leadNameTh, item.leadNameEn)}
          canType={item.speaksFirst !== false}
          onShuffle={onShuffle}
        />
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
        {episode !== null && (
          <motion.p
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ ...SPRING, delay: 0.25 }}
            className="absolute top-4 left-4 line-clamp-6 max-w-[52%] origin-bottom-right sm:max-w-64 rounded-lg border-3 border-ink bg-cream px-3 py-2 font-display text-label font-bold text-balance text-ink sm:-left-10"
          >
            {wordsOf(say(leadLineTh, leadLineEn))}
          </motion.p>
        )}
      </div>
    </section>
  )
}

/** The first answer can be typed right here. The story then opens with it in place. */
function TryAnswer({
  story,
  name,
  canType,
  onShuffle,
}: {
  story: string
  name: string
  canType: boolean
  onShuffle: () => void
}) {
  const { t } = useTranslation()
  const [, navigate] = useLocation()
  const [text, setText] = useState('')
  const href = `/stories/${story}/play`
  const keep = () => canType && text.trim() && keepFirstWords(story, text.trim())
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        keep()
        navigate(href)
      }}
      className="flex w-full max-w-xl flex-col gap-3"
    >
      {canType && (
        <Input
          value={text}
          maxLength={FIRST_WORDS}
          aria-label={t('pages.explore.tryIt', { name })}
          placeholder={t('pages.explore.tryIt', { name })}
          onChange={(event) => setText(event.target.value)}
          className="min-h-13 text-lead"
        />
      )}
      <div className="flex flex-wrap gap-3">
        <Link
          href={href}
          onClick={keep}
          className={`${buttonClass('primary', 'lg')} whitespace-nowrap max-sm:flex-1`}
        >
          {t(text.trim() ? 'pages.explore.swipe.answer' : 'pages.explore.playNow')}
        </Link>
        <Button variant="secondary" size="lg" onClick={onShuffle}>
          {t('pages.explore.shuffle')}
        </Button>
      </div>
    </form>
  )
}
