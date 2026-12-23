import type { CatalogListResponse, CatalogSeasonId } from '@ep/contracts'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { pickLocale } from '../../components/StageLorePanels.tsx'
import { Button } from '../../ui/index.ts'
import { ACCENT_TAG } from './catalogApi.ts'
import { PosterCard } from './PosterCard.tsx'
import { useCatalog } from './useCatalog.ts'

const FIRST_POSTERS = 12
const MORE_POSTERS = 24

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
        <ul className="grid grid-cols-3 gap-2.5 sm:gap-4 lg:grid-cols-6">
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
