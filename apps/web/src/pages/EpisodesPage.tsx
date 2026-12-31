import {
  type CatalogListResponse,
  type CatalogSummaryItem,
  SAGA_ROMANCE_SUBGENRES,
  type SagaRomanceSubGenre,
  StoryMood,
  UNCHAINED_SEASON_ID,
} from '@ep/contracts'
import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useSearchParams } from 'wouter'
import { pickLocale } from '../components/StageLorePanels.tsx'
import { CaseShelf } from '../features/cases/CaseShelf.tsx'
import {
  nextSessionSeed,
  readSessionSeen,
  recordSessionSeen,
} from '../features/catalog/recommend.ts'
import { useCatalog } from '../features/catalog/useCatalog.ts'
import { MadeShelf } from '../features/community/MadeShelf.tsx'
import { FollowedShelf } from '../features/creators/FollowedShelf.tsx'
import { penNameOfStory } from '../features/creators/penNames.ts'
import {
  FacesShelf,
  GenreTiles,
  MoodPicker,
  useCharacterName,
} from '../features/explore/choices.tsx'
import {
  EpisodeQuickViewModal,
  QuickViewProvider,
} from '../features/explore/EpisodeQuickViewModal.tsx'
import {
  applyExploreFilters,
  countActiveFilters,
  type ExploreFilters,
  FilterBar,
  readExploreFilters,
} from '../features/explore/FilterBar.tsx'
import { FOR_YOU, GenreRail, genrePath, WITH_FRIENDS } from '../features/explore/GenreRail.tsx'
import { GlobalBlendShelf } from '../features/explore/GlobalBlendShelf.tsx'
import { CreatorsShelf, PopularShelf } from '../features/explore/PeopleShelves.tsx'
import { LaterShelf, Shelf } from '../features/explore/Shelf.tsx'
import { StageCards } from '../features/explore/StageCards.tsx'
import { StoryCard } from '../features/explore/StoryCard.tsx'
import { POSTER_GRID, StoryGrid } from '../features/explore/StoryGrid.tsx'
import { type Shelves, shelvesOf } from '../features/explore/shelves.ts'
import { TodaysPick } from '../features/explore/TodaysPick.tsx'
import { useKeepPlace } from '../features/explore/useGrowingList.ts'
import { SourceSurveyStrip } from '../features/onboarding/SourceSurveyStrip.tsx'
import { FrameClipsStrip } from '../features/saga/ClipPlayerModal.tsx'
import { readSoloSave } from '../features/solo/soloSave.ts'
import { useSession } from '../lib/auth-client.ts'
import { Bone, PosterBones } from '../ui/Bones.tsx'
import { IconFilter, IconSearch, IconSpark } from '../ui/ExploreIcons.tsx'
import { Button, buttonClass, StageFrame } from '../ui/index.ts'

/** Where somebody finds something to play. */
export function EpisodesPage() {
  const { t } = useTranslation()
  const { catalog, status, retry } = useCatalog()
  const [params, setParams] = useSearchParams()
  const genre = params.get('genre') ?? FOR_YOU
  const wanted = params.get('q') ?? ''
  const mood = StoryMood.safeParse(params.get('mood')).data
  const face = params.get('with')
  const filters = useMemo(() => readExploreFilters(params), [params])
  const activeFilterCount = countActiveFilters(filters)
  const [filtersOpen, setFiltersOpen] = useState(activeFilterCount > 0)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem('ep.explore.sidebarCollapsed') === '1'
    } catch {
      return false
    }
  })

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev
      try {
        window.localStorage.setItem('ep.explore.sidebarCollapsed', next ? '1' : '0')
      } catch {
        // ignore storage restrictions
      }
      return next
    })
  }

  // Defer heavy poster-grid swaps so clicking a genre pill or typing search responds in <16ms.
  const deferredGenre = useDeferredValue(genre)
  const deferredWanted = useDeferredValue(wanted)
  const deferredMood = useDeferredValue(mood)
  const deferredFace = useDeferredValue(face)
  const deferredFilters = useDeferredValue(filters)
  const hasFilters = countActiveFilters(deferredFilters) > 0
  const isFront = genre === FOR_YOU && !wanted && !face && activeFilterCount === 0
  useKeepPlace(catalog !== null)

  const updateFilters = (patch: Partial<ExploreFilters>) => {
    const next = new URLSearchParams(params)
    for (const [key, val] of Object.entries(patch)) {
      if (!val || val === 'all') next.delete(key)
      else next.set(key, val)
    }
    setParams(next, { replace: true })
  }

  const clearFilters = () => {
    const next = new URLSearchParams(params)
    for (const key of ['style', 'format', 'diff', 'len', 'play']) next.delete(key)
    setParams(next, { replace: true })
  }

  const filteredCount = useMemo(() => {
    if (!catalog) return 0
    return applyExploreFilters(catalog.items, filters).length
  }, [catalog, filters])

  const quickViewId = params.get('view')
  const quickViewItem = useMemo(
    () => (quickViewId ? catalog?.items.find((it) => it.id === quickViewId) : undefined),
    [catalog, quickViewId],
  )
  const openQuickView = (id: string) => {
    const next = new URLSearchParams(params)
    next.set('view', id)
    setParams(next)
  }
  const closeQuickView = () => {
    const next = new URLSearchParams(params)
    next.delete('view')
    setParams(next, { replace: true })
  }

  return (
    <QuickViewProvider value={openQuickView}>
      <StageFrame wide>
        <h1 className="sr-only">{t('pages.episodes.heading')}</h1>
        <div
          className={`grid grid-cols-[minmax(0,1fr)] gap-4 transition-[grid-template-columns] duration-200 lg:gap-7 ${
            sidebarCollapsed
              ? 'lg:grid-cols-[4.25rem_minmax(0,1fr)]'
              : 'lg:grid-cols-[15.5rem_minmax(0,1fr)]'
          }`}
        >
          <GenreRail
            catalog={catalog}
            chosen={wanted ? '' : genre}
            collapsed={sidebarCollapsed}
            onToggleCollapse={toggleSidebar}
          />
          <div className="flex min-w-0 flex-col gap-8 max-sm:gap-6">
            <div className="flex min-w-0 flex-col gap-3">
              <TopBar
                wanted={wanted}
                filtersOpen={filtersOpen}
                activeFilterCount={activeFilterCount}
                onToggleFilters={() => setFiltersOpen((open) => !open)}
              />
              {activeFilterCount > 0 && !filtersOpen && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {filters.style !== 'all' && (
                    <button
                      type="button"
                      onClick={() => updateFilters({ style: 'all' })}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-pill border border-marquee/60 bg-marquee/15 px-3 py-1 font-display text-caption font-bold text-marquee hover:bg-marquee/25"
                    >
                      <span>{t(`pages.explore.filter.style.${filters.style}`)}</span>
                      <span aria-hidden="true">×</span>
                    </button>
                  )}
                  {filters.format !== 'all' && (
                    <button
                      type="button"
                      onClick={() => updateFilters({ format: 'all' })}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-pill border border-marquee/60 bg-marquee/15 px-3 py-1 font-display text-caption font-bold text-marquee hover:bg-marquee/25"
                    >
                      <span>{t(`pages.explore.filter.format.${filters.format}`)}</span>
                      <span aria-hidden="true">×</span>
                    </button>
                  )}
                  {filters.diff !== 'all' && (
                    <button
                      type="button"
                      onClick={() => updateFilters({ diff: 'all' })}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-pill border border-marquee/60 bg-marquee/15 px-3 py-1 font-display text-caption font-bold text-marquee hover:bg-marquee/25"
                    >
                      <span>{t(`pages.explore.filter.diff.${filters.diff}`)}</span>
                      <span aria-hidden="true">×</span>
                    </button>
                  )}
                  {filters.len !== 'all' && (
                    <button
                      type="button"
                      onClick={() => updateFilters({ len: 'all' })}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-pill border border-marquee/60 bg-marquee/15 px-3 py-1 font-display text-caption font-bold text-marquee hover:bg-marquee/25"
                    >
                      <span>{t(`pages.explore.filter.len.${filters.len}`)}</span>
                      <span aria-hidden="true">×</span>
                    </button>
                  )}
                  {filters.play !== 'all' && (
                    <button
                      type="button"
                      onClick={() => updateFilters({ play: 'all' })}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-pill border border-marquee/60 bg-marquee/15 px-3 py-1 font-display text-caption font-bold text-marquee hover:bg-marquee/25"
                    >
                      <span>{t(`pages.explore.filter.play.${filters.play}`)}</span>
                      <span aria-hidden="true">×</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="cursor-pointer px-2 font-display text-caption font-bold text-cream-dim hover:text-cream hover:underline"
                  >
                    {t('pages.explore.filter.clear')}
                  </button>
                </div>
              )}
              {filtersOpen && (
                <FilterBar
                  filters={filters}
                  items={catalog?.items}
                  onChange={updateFilters}
                  onClear={clearFilters}
                  resultCount={filteredCount}
                />
              )}
            </div>
            {status === 'loading' && <ExploreBones />}
            {status === 'error' && (
              <div role="alert" className="flex flex-col items-center gap-4 py-16 text-center">
                <p className="text-lead text-cream">{t('pages.catalog.error')}</p>
                <Button onClick={retry}>{t('retry', { ns: 'solo' })}</Button>
              </div>
            )}
            {deferredGenre === WITH_FRIENDS && !deferredWanted && !hasFilters ? (
              <FriendsHub catalog={catalog} />
            ) : (
              catalog && (
                <Stories
                  catalog={catalog}
                  genre={deferredGenre}
                  wanted={deferredWanted}
                  mood={deferredMood}
                  face={deferredFace}
                  filters={deferredFilters}
                  onClearFilters={clearFilters}
                />
              )
            )}
            {/* These come from elsewhere, so they are there without the catalogue too. */}
            {!catalog && isFront && (
              <>
                <FriendsShelf />
                <MadeShelf />
              </>
            )}
          </div>
        </div>
        {quickViewId && (
          <EpisodeQuickViewModal
            episodeId={quickViewId}
            turns={quickViewItem?.turns}
            onClose={closeQuickView}
          />
        )}
      </StageFrame>
    </QuickViewProvider>
  )
}

function TopBar({
  wanted,
  filtersOpen,
  activeFilterCount,
  onToggleFilters,
}: {
  wanted: string
  filtersOpen: boolean
  activeFilterCount: number
  onToggleFilters: () => void
}) {
  const { t } = useTranslation()
  const [, navigate] = useLocation()
  const look = (text: string) =>
    navigate(text ? `/episodes?q=${encodeURIComponent(text)}` : genrePath(FOR_YOU), {
      replace: wanted !== '',
    })
  return (
    <div className="flex items-center gap-2.5">
      <div className="relative min-w-0 flex-1">
        <IconSearch
          size={18}
          className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-cream-dim"
        />
        <input
          type="search"
          value={wanted}
          onChange={(event) => look(event.target.value)}
          placeholder={t('pages.catalog.searchPlaceholder')}
          aria-label={t('pages.catalog.searchPlaceholder')}
          maxLength={80}
          className="min-h-12 w-full min-w-0 rounded-pill border-2 border-cream/15 bg-ink-soft pr-5 pl-11 text-body text-cream placeholder:text-muted focus-visible:border-marquee focus-visible:outline-none"
        />
      </div>
      <Button
        variant={filtersOpen || activeFilterCount > 0 ? 'primary' : 'secondary'}
        size="sm"
        aria-expanded={filtersOpen}
        onClick={onToggleFilters}
        className="min-h-12 shrink-0 gap-1.5 rounded-pill px-4"
      >
        <IconFilter size={16} />
        <span className="max-sm:hidden">{t('pages.explore.filter.button')}</span>
        {activeFilterCount > 0 && (
          <span className="inline-flex size-5 items-center justify-center rounded-pill bg-ink font-mono text-micro font-black text-marquee">
            {activeFilterCount}
          </span>
        )}
      </Button>
      <Link href="/create" className={`${buttonClass('primary', 'sm')} shrink-0 gap-1.5 lg:hidden`}>
        <IconSpark size={14} />
        {t('pages.explore.createShort')}
      </Link>
    </div>
  )
}

function ExploreBones() {
  const { t } = useTranslation()
  return (
    <>
      <Bone className="h-72 rounded-card" />
      <PosterBones label={t('pages.catalog.loading')} count={14} className={POSTER_GRID} />
    </>
  )
}

function Stories({
  catalog,
  genre,
  wanted,
  mood,
  face,
  filters,
  onClearFilters,
}: {
  catalog: CatalogListResponse
  genre: string
  wanted: string
  mood: StoryMood | undefined
  face: string | null
  filters: ExploreFilters
  onClearFilters: () => void
}) {
  const { t, i18n } = useTranslation()
  const nameOf = useCharacterName()
  const [seed, setSeed] = useState(nextSessionSeed)
  const [seenIds] = useState<ReadonlySet<string>>(readSessionSeen)
  const shelves = useMemo(
    () => shelvesOf(catalog, readSoloSave, seed, seenIds),
    [catalog, seed, seenIds],
  )
  const { seasons } = catalog
  const activeFilters = countActiveFilters(filters)

  useEffect(() => {
    const unchainedTop = shelves.all
      .filter((item) => item.seasonId === UNCHAINED_SEASON_ID)
      .slice(0, 3)
      .map(({ id }) => id)
    const shownAtTop = [
      ...(shelves.pick ? [shelves.pick.id] : []),
      ...unchainedTop,
      ...shelves.forYou.slice(0, 5).map(({ id }) => id),
    ]
    recordSessionSeen(shownAtTop)
  }, [shelves.pick, shelves.forYou, shelves.all])

  if (wanted || activeFilters > 0) {
    const needle = wanted.trim().toLowerCase()
    const base = activeFilters > 0 ? applyExploreFilters(shelves.all, filters) : shelves.all
    const found = needle
      ? base.filter(({ id, titleTh, titleEn, hookTh, hookEn, leadNameTh, leadNameEn, tags }) => {
          const { nameTh = '', nameEn = '' } = penNameOfStory(id) ?? {}
          const texts = [
            titleTh,
            titleEn,
            hookTh,
            hookEn,
            leadNameTh,
            leadNameEn,
            nameTh,
            nameEn,
            ...(tags ?? []),
          ]
          return texts.some((text) => text.toLowerCase().includes(needle))
        })
      : base
    const title = wanted
      ? t('pages.explore.found', { wanted })
      : t('pages.explore.filter.resultsHeading')
    if (found.length === 0 && activeFilters > 0) {
      return (
        <section className="flex flex-col items-center gap-4 rounded-card border-2 border-cream/15 bg-ink-soft/70 px-6 py-12 text-center">
          <p className="max-w-md text-lead text-cream-dim">{t('pages.explore.filter.emptyHint')}</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button variant="primary" onClick={onClearFilters}>
              {t('pages.explore.filter.clearAllCta')}
            </Button>
            <Link href="/create" className={buttonClass('secondary', 'md')}>
              {t('pages.explore.filter.createStyleCta')}
            </Link>
          </div>
        </section>
      )
    }
    return <StoryGrid title={title} items={found} seasons={seasons} />
  }
  if (face) {
    const found = shelves.all.filter(({ castAssetIds }) => castAssetIds.includes(face))
    const title = t('pages.explore.with', { name: nameOf(face) })
    return <StoryGrid key={face} title={title} items={found} seasons={seasons} />
  }
  if (mood) {
    const found = shelves.all.filter((item) => item.mood === mood)
    return <StoryGrid key={mood} title={t(`mood.${mood}`)} items={found} seasons={seasons} />
  }
  const chosen = shelves.genres.find(({ season }) => season.id === genre)
  if (chosen) {
    const { season, items } = chosen
    const title = pickLocale(i18n.language, season.titleTh, season.titleEn)
    return (
      <div key={season.id} className="contents">
        <MadeShelf genre={season.id} />
        <StoryGrid title={title} items={items} seasons={seasons} />
      </div>
    )
  }
  return (
    <ForYou
      catalog={catalog}
      shelves={shelves}
      seed={seed}
      onShuffle={() => setSeed((value) => value + 1)}
    />
  )
}

function FriendsShelf() {
  const { t } = useTranslation()
  return (
    <Shelf title={t('pages.explore.friends')} hint={t('pages.explore.friendsHint')} look="wide">
      <StageCards />
    </Shelf>
  )
}

function FriendsHub({ catalog }: { catalog: CatalogListResponse | null }) {
  const { t } = useTranslation(['common', 'lobby'])
  const items = catalog?.items.slice(0, 12) ?? []
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-cream/12 bg-ink-soft/80 px-5 py-4">
        <div>
          <h2 className="font-display text-lead font-bold text-cream">
            {t('pages.explore.friends')}
          </h2>
          <p className="text-small text-cream-dim">{t('pages.explore.friendsHint')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/room/new/setup" className={buttonClass('clean', 'md')}>
            {t('pages.explore.hostPartyCta')}
          </Link>
          <Link href="/rooms" className={buttonClass('cleanSecondary', 'md')}>
            {t('open.title', { ns: 'lobby' })}
          </Link>
        </div>
      </div>
      <FriendsShelf />
      {items.length > 0 && catalog && (
        <section aria-labelledby="friends-catalog-heading" className="flex flex-col gap-4">
          <h2 id="friends-catalog-heading" className="font-display text-heading font-black italic">
            {t('pages.explore.friendsCatalog')}
          </h2>
          <ul className={POSTER_GRID}>
            {items.map((item) => (
              <li key={item.id} className="flex flex-col gap-1.5">
                <StoryCard item={item} seasons={catalog.seasons} />
                <Link
                  href={`/room/new/setup?stage=${item.id}`}
                  className={`${buttonClass('secondary', 'sm')} w-full`}
                >
                  {t('pages.explore.hostThisStory')}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

function ForYou({
  catalog,
  shelves,
  seed,
  onShuffle,
}: {
  catalog: CatalogListResponse
  shelves: Shelves
  seed: number
  onShuffle: () => void
}) {
  const { t, i18n } = useTranslation()
  const { data: session } = useSession()
  const { seasons } = catalog
  const say = (th: string, en: string) => pickLocale(i18n.language, th, en)
  const { pick, unfinished, forYou, because, easy, genres, all } = shelves
  const [romanceFilter, setRomanceFilter] = useState<'all' | SagaRomanceSubGenre>('all')
  const seasonOf = (id: string) => seasons.find((season) => season.id === id)
  const cards = (items: Shelves['all']) =>
    items.map((item) => (
      <li key={item.id}>
        <StoryCard item={item} seasons={seasons} />
      </li>
    ))
  const flagshipSagas = useMemo(
    () =>
      all
        .filter((item) => Boolean(item.coverTypography))
        .sort((a, b) => (b.eventNodeCount ?? 0) - (a.eventNodeCount ?? 0)),
    [all],
  )
  const romanceItems = useMemo(() => {
    const manhwaPool = all.filter((item) => Boolean(item.romanceSubGenre))
    const pool =
      manhwaPool.length > 0 ? manhwaPool : all.filter((item) => item.seasonId === 's02-romcom-love')
    const sorted = [...pool].sort((a, b) => {
      const aFlag = a.coverTypography ? 1 : 0
      const bFlag = b.coverTypography ? 1 : 0
      if (aFlag !== bFlag) return bFlag - aFlag
      return (b.eventNodeCount ?? 0) - (a.eventNodeCount ?? 0)
    })
    if (romanceFilter === 'all') return sorted.slice(0, 16)
    return sorted.filter((item) => item.romanceSubGenre === romanceFilter)
  }, [all, romanceFilter])
  const availableRomanceSubs = useMemo(() => {
    const present = new Set<SagaRomanceSubGenre>()
    for (const item of all) {
      if (item.romanceSubGenre) present.add(item.romanceSubGenre)
    }
    return SAGA_ROMANCE_SUBGENRES.filter((s) => present.has(s))
  }, [all])
  const unchainedItems = useMemo(
    () => all.filter((item) => item.seasonId === UNCHAINED_SEASON_ID),
    [all],
  )
  const carouselPicks = useMemo(() => {
    const curated: CatalogSummaryItem[] = []
    const seen = new Set<string>()
    const add = (candidate: CatalogSummaryItem | undefined) => {
      if (!candidate || seen.has(candidate.id)) return
      seen.add(candidate.id)
      curated.push(candidate)
    }
    for (const saga of flagshipSagas.slice(0, 6)) add(saga)
    add(pick)
    for (const uw of unchainedItems.slice(0, 2)) add(uw)
    return curated.slice(0, 9)
  }, [flagshipSagas, pick, unchainedItems])
  return (
    <>
      {carouselPicks.length > 0 && (
        <TodaysPick
          items={carouselPicks}
          genreOf={(seasonId) => {
            const found = seasonOf(seasonId)
            return found ? say(found.titleTh, found.titleEn) : ''
          }}
          onShuffle={onShuffle}
        />
      )}
      <MoodPicker chosen={undefined} />
      <SourceSurveyStrip />
      {romanceItems.length > 0 && (
        <section aria-labelledby="romance-hub-heading" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2
                id="romance-hub-heading"
                className="font-display text-heading font-black text-cream italic"
              >
                {t('pages.explore.romanceHub')}
              </h2>
              <p className="text-small text-cream-dim">{t('pages.explore.romanceHubHint')}</p>
            </div>
          </div>
          {availableRomanceSubs.length > 1 && (
            <div className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
              {(['all', ...availableRomanceSubs] as const).map((sub) => {
                const active = romanceFilter === sub
                return (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => setRomanceFilter(sub)}
                    className={`shrink-0 cursor-pointer rounded-pill border px-3 py-1.5 font-display text-caption font-bold transition-colors ${
                      active
                        ? 'border-drama bg-drama text-cream'
                        : 'border-cream/15 bg-ink-soft text-cream-dim hover:border-drama/60 hover:text-cream'
                    }`}
                  >
                    {t(`pages.explore.romanceSub.${sub}`)}
                  </button>
                )
              })}
            </div>
          )}
          <Shelf title="" hint="">
            {cards(romanceItems)}
          </Shelf>
        </section>
      )}
      {unchainedItems.length > 0 && (
        <Shelf
          title={t('pages.explore.unchained')}
          hint={t('pages.explore.unchainedHint')}
          all={{ href: genrePath(UNCHAINED_SEASON_ID), label: t('wall.all', { ns: 'create' }) }}
        >
          {cards(unchainedItems)}
        </Shelf>
      )}
      <FrameClipsStrip />
      <GlobalBlendShelf seasons={seasons} refreshKey={seed} />
      {unfinished.length > 0 && <Shelf title={t('pages.explore.goOn')}>{cards(unfinished)}</Shelf>}
      <FriendsShelf />
      <CaseShelf />
      {session?.user && <FollowedShelf catalog={catalog} />}
      <Shelf title={t('pages.explore.forYou')} hint={t('pages.explore.forYouHint')}>
        {cards(forYou)}
      </Shelf>
      <FacesShelf items={catalog.items} />
      <PopularShelf catalog={catalog} />
      {because && because.items.length > 0 && (
        <Shelf
          title={t('pages.explore.because', {
            title: say(because.like.titleTh, because.like.titleEn),
          })}
        >
          {cards(because.items)}
        </Shelf>
      )}
      <MadeShelf withCreate />
      <GenreTiles genres={genres} />
      <CreatorsShelf />
      <LaterShelf>
        <Shelf title={t('pages.explore.easy')} hint={t('pages.explore.easyHint')}>
          {cards(easy)}
        </Shelf>
      </LaterShelf>
      <LaterShelf>
        <StoryGrid title={t('pages.explore.all')} items={all} seasons={seasons} />
      </LaterShelf>
    </>
  )
}
