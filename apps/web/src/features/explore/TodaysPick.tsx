import { assetSrcSet, assetUrl, hasAsset } from '@ep/assets'
import { type CatalogSummaryItem, wordsOf } from '@ep/contracts'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'wouter'
import { pickLocale } from '../../components/StageLorePanels.tsx'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { ActorAvatar } from '../../stage/renderers/ActorAvatar.tsx'
import { plateForStagePreset } from '../../stage/renderers/stagePlates.ts'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { IconChevron } from '../../ui/ExploreIcons.tsx'
import { Input } from '../../ui/Field.tsx'
import { Pill } from '../../ui/Pill.tsx'
import { fetchCatalogEpisode } from '../catalog/catalogApi.ts'
import { useByline } from '../creators/penNames.ts'
import { useLoaded } from '../creators/useLoaded.ts'
import { keepFirstWords } from '../solo/firstWords.ts'

const FIRST_WORDS = 200
const AUTO_ROTATE_MS = 7000
const SPRING = { type: 'spring', stiffness: 260, damping: 22 } as const

/** Auto-advancing multi-format Hero Spotlight Carousel (pauses on hover, typing, or reducedMotion). */
export function TodaysPick({
  items,
  genreOf,
  onShuffle,
}: {
  items: readonly CatalogSummaryItem[]
  genreOf: (seasonId: string) => string
  onShuffle: () => void
}) {
  const { i18n } = useTranslation()
  const reducedMotion = useReducedMotion()
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)

  const count = items.length
  const safeIndex = count > 0 ? index % count : 0
  const item = items[safeIndex]

  useEffect(() => {
    if (paused || reducedMotion || count <= 1) return
    const timer = window.setInterval(() => {
      setIndex((cur) => (cur + 1) % count)
    }, AUTO_ROTATE_MS)
    return () => window.clearInterval(timer)
  }, [paused, reducedMotion, count])

  if (!item) return null
  const say = (th: string, en: string) => keepThaiWords(pickLocale(i18n.language, th, en))
  const genre = genreOf(item.seasonId)

  return (
    <HeroSlide
      item={item}
      genre={genre}
      index={safeIndex}
      slideIds={items.map((entry) => entry.id)}
      say={say}
      onPauseChange={setPaused}
      onPrev={() => setIndex((cur) => (cur - 1 + count) % count)}
      onNext={() => setIndex((cur) => (cur + 1) % count)}
      onSelect={setIndex}
      onShuffle={() => {
        if (count > 1) setIndex((cur) => (cur + 1) % count)
        else onShuffle()
      }}
    />
  )
}

function HeroSlide({
  item,
  genre,
  index,
  slideIds,
  say,
  onPauseChange,
  onPrev,
  onNext,
  onSelect,
  onShuffle,
}: {
  item: CatalogSummaryItem
  genre: string
  index: number
  slideIds: readonly string[]
  say: (th: string, en: string) => string
  onPauseChange: (paused: boolean) => void
  onPrev: () => void
  onNext: () => void
  onSelect: (idx: number) => void
  onShuffle: () => void
}) {
  const { t, i18n } = useTranslation()
  const count = slideIds.length
  const by = useByline(item.id)
  const { id, primaryBackdropId: place, leadAssetId: lead } = item
  const [episode] = useLoaded(() => fetchCatalogEpisode(id), id)
  const opening = episode && episode !== 'failed' ? episode.chapters[0] : undefined
  const { leadLineTh, leadLineEn } = opening ?? item
  const plateId = plateForStagePreset(item.stagePreset)
  const effectivePlace = plateId ?? (hasAsset(place) ? place : undefined)
  const isCustomActor = Boolean(item.actorPreview && item.actorPreview.kind !== 'portrait')

  return (
    <section
      aria-labelledby="todays-pick"
      onMouseEnter={() => onPauseChange(true)}
      onMouseLeave={() => onPauseChange(false)}
      onFocusCapture={() => onPauseChange(true)}
      onBlurCapture={() => onPauseChange(false)}
      className="relative isolate grid min-h-72 overflow-hidden rounded-card border-3 border-marquee shadow-offset-onair sm:grid-cols-[1.25fr_1fr]"
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={`bg-${id}`}
          initial={{ opacity: 0.35 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0.35 }}
          transition={{ duration: 0.35 }}
          className="absolute inset-0 -z-10"
        >
          {effectivePlace && (
            <img
              src={assetUrl(effectivePlace, 1536)}
              srcSet={assetSrcSet(effectivePlace)}
              sizes="(min-width: 1024px) 75vw, 100vw"
              alt=""
              fetchPriority="high"
              className="size-full object-cover"
            />
          )}
        </motion.div>
      </AnimatePresence>
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-ink via-ink/80 to-ink/20 sm:bg-gradient-to-r sm:from-ink sm:via-ink/75 sm:to-transparent" />

      <div className="flex flex-col items-start justify-center gap-3 p-5 max-sm:order-2 sm:p-8">
        <div className="flex flex-wrap items-center gap-2">
          {genre && <Pill tone="marquee">{genre}</Pill>}
          <Pill>{t('pages.explore.minutes', { count: item.minutes })}</Pill>
          {item.visualStyle && item.visualStyle !== 'portrait' && (
            <Pill>{item.visualStyle.toUpperCase()}</Pill>
          )}
        </div>
        <h2
          id="todays-pick"
          className="font-display text-heading font-black text-balance text-cream italic sm:text-display"
        >
          {item.localized?.[i18n.language]?.title ?? say(item.titleTh, item.titleEn)}
        </h2>
        <p className="-mt-1 text-label font-bold text-marquee">{by}</p>
        <p className="line-clamp-2 max-w-xl text-body text-cream max-sm:hidden">
          {item.localized?.[i18n.language]?.hook ?? say(item.hookTh, item.hookEn)}
        </p>
        <TryAnswer
          key={id}
          story={id}
          name={say(item.leadNameTh, item.leadNameEn)}
          canType={item.speaksFirst !== false}
          isParty={item.modeLabel === 'party' || item.modeLabel === 'social-deduction'}
          onShuffle={onShuffle}
        />

        {/* Carousel dots + prev/next controls */}
        {count > 1 && (
          <div className="mt-1 flex items-center gap-2">
            <button
              type="button"
              onClick={onPrev}
              aria-label={t('pages.explore.prevSlide')}
              className="flex size-8 cursor-pointer items-center justify-center rounded-pill border border-cream/25 bg-ink/70 text-cream hover:border-marquee hover:text-marquee"
            >
              <IconChevron size={15} direction="left" />
            </button>
            <div
              className="flex items-center gap-1.5"
              role="tablist"
              aria-label={t('pages.explore.spotlights', { defaultValue: 'Spotlights' })}
            >
              {slideIds.map((slideId, idx) => (
                <button
                  key={slideId}
                  type="button"
                  role="tab"
                  aria-selected={idx === index}
                  aria-label={`Slide ${idx + 1}`}
                  onClick={() => onSelect(idx)}
                  className={`h-2 cursor-pointer rounded-pill transition-all ${
                    idx === index ? 'w-6 bg-marquee' : 'w-2 bg-cream/35 hover:bg-cream/65'
                  }`}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={onNext}
              aria-label={t('pages.explore.nextSlide')}
              className="flex size-8 cursor-pointer items-center justify-center rounded-pill border border-cream/25 bg-ink/70 text-cream hover:border-marquee hover:text-marquee"
            >
              <IconChevron size={15} direction="right" />
            </button>
          </div>
        )}
      </div>

      <div className="relative h-48 sm:h-auto">
        <AnimatePresence mode="wait">
          <motion.div
            key={`actor-${id}`}
            initial={{ x: 42, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -24, opacity: 0 }}
            transition={SPRING}
            className="absolute inset-0 flex items-end justify-center"
          >
            {isCustomActor ? (
              <ActorAvatar
                visual={item.actorPreview}
                portrait={lead}
                alt={say(item.leadNameTh, item.leadNameEn)}
                pose="neutral"
                className="h-[92%] w-[88%] object-contain object-bottom drop-shadow-lg"
              />
            ) : (
              hasAsset(lead) && (
                <img
                  src={assetUrl(lead, 1024)}
                  alt=""
                  className="h-[96%] object-contain object-bottom"
                />
              )
            )}
          </motion.div>
        </AnimatePresence>
        {episode !== null && (
          <motion.p
            key={`line-${id}`}
            initial={{ scale: 0.72, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ ...SPRING, delay: 0.18 }}
            className="absolute top-4 left-4 line-clamp-5 max-w-[56%] origin-bottom-right rounded-lg border-3 border-ink bg-cream px-3 py-2 font-display text-label font-bold text-balance text-ink sm:-left-10 sm:max-w-64"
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
  isParty,
  onShuffle,
}: {
  story: string
  name: string
  canType: boolean
  isParty: boolean
  onShuffle: () => void
}) {
  const { t } = useTranslation()
  const [, navigate] = useLocation()
  const [text, setText] = useState('')
  const href = isParty ? `/room/new/setup?stage=${story}` : `/stories/${story}/play`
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
      {canType && !isParty && (
        <Input
          value={text}
          maxLength={FIRST_WORDS}
          aria-label={t('pages.explore.tryIt', { name })}
          placeholder={t('pages.explore.tryIt', { name })}
          onChange={(event) => setText(event.target.value)}
          className="min-h-12 text-lead"
        />
      )}
      <div className="flex flex-wrap gap-3">
        <Link
          href={href}
          onClick={keep}
          className={`${buttonClass('primary', 'lg')} whitespace-nowrap max-sm:flex-1`}
        >
          {isParty
            ? t('pages.explore.hostPartyCta')
            : t(text.trim() ? 'pages.explore.swipe.answer' : 'pages.explore.playNow')}
        </Link>
        <Button variant="secondary" size="lg" onClick={onShuffle}>
          {t('pages.explore.shuffle')}
        </Button>
      </div>
    </form>
  )
}
