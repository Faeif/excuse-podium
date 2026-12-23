import { assetUrl, hasAsset } from '@ep/assets'
import type { CatalogListResponse, CatalogSeasonId, CatalogSummaryItem } from '@ep/contracts'
import { motion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { pickLocale } from '../../components/StageLorePanels.tsx'
import { Button, Sticker } from '../../ui/index.ts'
import { readSoloSave, SOLO_ENDINGS } from '../solo/soloSave.ts'
import { ACCENT_TAG, fetchCatalogList } from './catalogApi.ts'

type CatalogState =
  { status: 'loading' } | { status: 'error' } | { status: 'ready'; catalog: CatalogListResponse }

const MotionLink = motion.create(Link)
const FIRST_POSTERS = 10
const MORE_POSTERS = 20

function useCatalog(): CatalogState {
  const [state, setState] = useState<CatalogState>({ status: 'loading' })
  useEffect(() => {
    let active = true
    fetchCatalogList().then(
      (catalog) => active && setState({ status: 'ready', catalog }),
      () => active && setState({ status: 'error' }),
    )
    return () => {
      active = false
    }
  }, [])
  return state
}

export function CatalogBrowser() {
  const { t } = useTranslation()
  const state = useCatalog()

  return (
    <section aria-labelledby="catalog-heading" className="flex flex-col gap-5">
      <div>
        <h2
          id="catalog-heading"
          className="font-display text-display font-bold text-balance text-cream italic"
        >
          {t('pages.catalog.heading')}
        </h2>
        <p className="mt-1 text-body text-cream-dim">{t('pages.catalog.subtitle')}</p>
      </div>
      {state.status === 'loading' && (
        <p className="text-body text-cream-dim" aria-live="polite">
          {t('pages.catalog.loading')}
        </p>
      )}
      {state.status === 'error' && (
        <p className="text-body text-onair" role="alert">
          {t('pages.catalog.error')}
        </p>
      )}
      {state.status === 'ready' && <CatalogGrid catalog={state.catalog} />}
    </section>
  )
}

function CatalogGrid({ catalog }: { catalog: CatalogListResponse }) {
  const { t, i18n } = useTranslation()
  const [season, setSeason] = useState<CatalogSeasonId | 'all'>('all')
  const [query, setQuery] = useState('')
  const [visible, setVisible] = useState(FIRST_POSTERS)
  const pickSeason = (next: CatalogSeasonId | 'all') => {
    setSeason(next)
    setVisible(FIRST_POSTERS)
  }
  const seasons = useMemo(() => new Map(catalog.seasons.map((s) => [s.id, s])), [catalog])

  const items = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return catalog.items.filter((item) => {
      if (season !== 'all' && item.seasonId !== season) return false
      if (!needle) return true
      return [item.titleTh, item.titleEn, item.hookTh, item.hookEn].some((text) =>
        text.toLowerCase().includes(needle),
      )
    })
  }, [catalog, season, query])

  const chip = (active: boolean) =>
    `inline-flex min-h-11 shrink-0 items-center rounded-pill border-2 px-4 font-display text-label font-bold transition-colors ${
      active
        ? 'border-cream bg-cream text-ink'
        : 'border-cream/20 text-cream hover:border-marquee focus-visible:border-marquee'
    }`

  return (
    <>
      <input
        type="search"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value)
          setVisible(FIRST_POSTERS)
        }}
        placeholder={t('pages.catalog.searchPlaceholder')}
        aria-label={t('pages.catalog.searchPlaceholder')}
        maxLength={80}
        className="min-h-12 w-full rounded-md border-2 border-cream/15 bg-ink-soft px-4 text-body text-cream placeholder:text-muted focus-visible:border-marquee focus-visible:outline-none"
      />
      <fieldset
        aria-label={t('pages.catalog.seasonFilter')}
        className="-mx-1 flex min-w-0 gap-2 overflow-x-auto border-0 px-1 pb-1"
      >
        <button
          type="button"
          aria-pressed={season === 'all'}
          className={chip(season === 'all')}
          onClick={() => pickSeason('all')}
        >
          {t('pages.catalog.allSeasons', { count: catalog.total })}
        </button>
        {catalog.seasons.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={season === s.id}
            className={chip(season === s.id)}
            onClick={() => pickSeason(s.id)}
          >
            {pickLocale(i18n.language, s.titleTh, s.titleEn)}
          </button>
        ))}
      </fieldset>
      {items.length === 0 ? (
        <p className="text-body text-cream-dim">{t('pages.catalog.empty')}</p>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {items.slice(0, visible).map((item) => {
            const meta = seasons.get(item.seasonId)
            return (
              <li key={item.id}>
                <PosterCard
                  item={item}
                  seasonLabel={meta ? pickLocale(i18n.language, meta.titleTh, meta.titleEn) : ''}
                  accent={meta ? ACCENT_TAG[meta.accentTone] : ACCENT_TAG.marquee}
                />
              </li>
            )
          })}
        </ul>
      )}
      {items.length > visible && (
        <Button
          variant="secondary"
          className="self-center max-sm:w-full"
          onClick={() => setVisible((count) => count + MORE_POSTERS)}
        >
          {t('pages.catalog.showMore', { count: items.length - visible })}
        </Button>
      )}
    </>
  )
}

interface PosterCardProps {
  item: CatalogSummaryItem
  seasonLabel: string
  accent: string
}

function PosterCard({ item, seasonLabel, accent }: PosterCardProps) {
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
          className={`absolute top-2 left-2 rounded-sm px-2 py-0.5 font-display text-caption font-extrabold ${accent}`}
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
      <p className="line-clamp-2 text-caption text-cream-dim">
        {pickLocale(i18n.language, item.hookTh, item.hookEn)}
      </p>
    </MotionLink>
  )
}
