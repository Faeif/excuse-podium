import {
  type CatalogListResponse,
  type CatalogSummaryItem,
  StoryMood,
  UNCHAINED_SEASON_ID,
} from '@ep/contracts'
import { useDeferredValue, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useSearchParams } from 'wouter'
import { pickLocale } from '../components/StageLorePanels.tsx'
import { CaseShelf } from '../features/cases/CaseShelf.tsx'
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
import { FOR_YOU, GenreRail, genrePath, WITH_FRIENDS } from '../features/explore/GenreRail.tsx'
import { CreatorsShelf, PopularShelf } from '../features/explore/PeopleShelves.tsx'
import { LaterShelf, Shelf } from '../features/explore/Shelf.tsx'
import { StageCards } from '../features/explore/StageCards.tsx'
import { StoryCard } from '../features/explore/StoryCard.tsx'
import { POSTER_GRID, StoryGrid } from '../features/explore/StoryGrid.tsx'
import { type Shelves, shelvesOf } from '../features/explore/shelves.ts'
import { TodaysPick } from '../features/explore/TodaysPick.tsx'
import { useKeepPlace } from '../features/explore/useGrowingList.ts'
import { readSoloSave } from '../features/solo/soloSave.ts'
import { useSession } from '../lib/auth-client.ts'
import { Bone, PosterBones } from '../ui/Bones.tsx'
import { IconSearch, IconSpark } from '../ui/ExploreIcons.tsx'
import { Button, buttonClass, StageFrame } from '../ui/index.ts'

const DAY_MS = 24 * 60 * 60_000

/** Where somebody finds something to play. */
export function EpisodesPage() {
  const { t } = useTranslation()
  const { catalog, status, retry } = useCatalog()
  const [params] = useSearchParams()
  const genre = params.get('genre') ?? FOR_YOU
  const wanted = params.get('q') ?? ''
  const mood = StoryMood.safeParse(params.get('mood')).data
  const face = params.get('with')
  // Defer heavy poster-grid swaps so clicking a genre pill or typing search responds in <16ms.
  const deferredGenre = useDeferredValue(genre)
  const deferredWanted = useDeferredValue(wanted)
  const deferredMood = useDeferredValue(mood)
  const deferredFace = useDeferredValue(face)
  const isFront = genre === FOR_YOU && !wanted && !face
  useKeepPlace(catalog !== null)
  return (
    <StageFrame wide>
      <h1 className="sr-only">{t('pages.episodes.heading')}</h1>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[15.5rem_minmax(0,1fr)] lg:gap-7">
        <GenreRail catalog={catalog} chosen={wanted ? '' : genre} />
        <div className="flex min-w-0 flex-col gap-8 max-sm:gap-6">
          <div className="flex min-w-0 flex-col gap-3">
            <TopBar wanted={wanted} />
            {isFront && <MoodPicker chosen={mood} />}
          </div>
          {status === 'loading' && <ExploreBones />}
          {status === 'error' && (
            <div role="alert" className="flex flex-col items-center gap-4 py-16 text-center">
              <p className="text-lead text-cream">{t('pages.catalog.error')}</p>
              <Button onClick={retry}>{t('retry', { ns: 'solo' })}</Button>
            </div>
          )}
          {deferredGenre === WITH_FRIENDS && !deferredWanted ? (
            <FriendsHub catalog={catalog} />
          ) : (
            catalog && (
              <Stories
                catalog={catalog}
                genre={deferredGenre}
                wanted={deferredWanted}
                mood={deferredMood}
                face={deferredFace}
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
    </StageFrame>
  )
}

function TopBar({ wanted }: { wanted: string }) {
  const { t } = useTranslation()
  const [, navigate] = useLocation()
  const look = (text: string) =>
    navigate(text ? `/episodes?q=${encodeURIComponent(text)}` : genrePath(FOR_YOU), {
      replace: wanted !== '',
    })
  return (
    <div className="flex items-center gap-3">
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
      <Link
        href="/room/new/setup?preset=duo"
        className={`${buttonClass('secondary', 'sm')} shrink-0 max-sm:hidden`}
      >
        {t('pages.explore.duoQuick')}
      </Link>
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
}: {
  catalog: CatalogListResponse
  genre: string
  wanted: string
  mood: StoryMood | undefined
  face: string | null
}) {
  const { t, i18n } = useTranslation()
  const nameOf = useCharacterName()
  const [seed, setSeed] = useState(() => Math.floor(Date.now() / DAY_MS))
  const shelves = useMemo(() => shelvesOf(catalog, readSoloSave, seed), [catalog, seed])
  const { seasons } = catalog
  if (wanted) {
    const needle = wanted.trim().toLowerCase()
    const found = shelves.all.filter(
      ({ id, titleTh, titleEn, hookTh, hookEn, leadNameTh, leadNameEn }) => {
        const { nameTh = '', nameEn = '' } = penNameOfStory(id) ?? {}
        const texts = [titleTh, titleEn, hookTh, hookEn, leadNameTh, leadNameEn, nameTh, nameEn]
        return texts.some((text) => text.toLowerCase().includes(needle))
      },
    )
    return (
      <StoryGrid title={t('pages.explore.found', { wanted })} items={found} seasons={seasons} />
    )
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
    <ForYou catalog={catalog} shelves={shelves} onShuffle={() => setSeed((value) => value + 1)} />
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
  const { t } = useTranslation()
  const items = catalog?.items.slice(0, 12) ?? []
  return (
    <>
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
  onShuffle,
}: {
  catalog: CatalogListResponse
  shelves: Shelves
  onShuffle: () => void
}) {
  const { t, i18n } = useTranslation()
  const { data: session } = useSession()
  const { seasons } = catalog
  const say = (th: string, en: string) => pickLocale(i18n.language, th, en)
  const { pick, unfinished, forYou, because, easy, genres, all } = shelves
  const seasonOf = (id: string) => seasons.find((season) => season.id === id)
  const cards = (items: Shelves['all']) =>
    items.map((item) => (
      <li key={item.id}>
        <StoryCard item={item} seasons={seasons} />
      </li>
    ))
  const unchainedItems = catalog.items.filter((item) => item.seasonId === UNCHAINED_SEASON_ID)
  const carouselPicks = useMemo(() => {
    const curated: CatalogSummaryItem[] = []
    const seen = new Set<string>()
    const add = (candidate: CatalogSummaryItem | undefined) => {
      if (!candidate || seen.has(candidate.id)) return
      seen.add(candidate.id)
      curated.push(candidate)
    }
    add(pick)
    // Interleave flagship 2.5D/Pixel/3D Unchained Worlds with top classic episodes.
    for (const uw of unchainedItems.slice(0, 3)) add(uw)
    for (const top of forYou) {
      if (curated.length >= 6) break
      add(top)
    }
    return curated
  }, [pick, unchainedItems, forYou])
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
      {unchainedItems.length > 0 && (
        <Shelf
          title={t('pages.explore.unchained')}
          hint={t('pages.explore.unchainedHint')}
          all={{ href: genrePath(UNCHAINED_SEASON_ID), label: t('wall.all', { ns: 'create' }) }}
        >
          {cards(unchainedItems)}
        </Shelf>
      )}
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
