import { assetUrl, hasAsset } from '@ep/assets'
import type { CatalogListResponse } from '@ep/contracts'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { pickLocale } from '../../components/StageLorePanels.tsx'
import { Bone } from '../../ui/Bones.tsx'

export const FOR_YOU = 'for-you'
export const WITH_FRIENDS = 'friends'
export const genrePath = (genre: string) =>
  genre === FOR_YOU ? '/episodes' : `/episodes?genre=${encodeURIComponent(genre)}`

interface Entry {
  id: string
  label: string
  picture: string
}

/** Every kind of story: down the side on a wide screen, along the top on a phone. */
export function GenreRail({
  catalog,
  chosen,
}: {
  catalog: CatalogListResponse | null
  chosen: string
}) {
  const { t, i18n } = useTranslation()
  const pictureOf = (season: string) =>
    catalog?.items.find(({ seasonId, flagship }) => seasonId === season && flagship)
      ?.primaryBackdropId ?? ''
  const entries: Entry[] = [
    { id: FOR_YOU, label: t('pages.explore.forYou'), picture: 'backdrop.game-show-stage' },
    { id: WITH_FRIENDS, label: t('pages.explore.friends'), picture: 'backdrop.classroom-r301' },
    ...(catalog?.seasons ?? []).map(({ id, titleTh, titleEn }) => ({
      id,
      label: pickLocale(i18n.language, titleTh, titleEn),
      picture: pictureOf(id),
    })),
  ]
  return (
    <nav
      aria-label={t('pages.explore.genres')}
      className="sticky top-20 z-20 -mx-4 bg-ink/95 px-4 backdrop-blur-md sm:-mx-6 sm:px-6 lg:top-24 lg:m-0 lg:max-h-[calc(100dvh-7rem)] lg:self-start lg:overflow-y-auto lg:bg-transparent lg:p-0 lg:backdrop-blur-none"
    >
      <ul className="flex gap-2 overflow-x-auto py-2 [scrollbar-width:none] lg:flex-col lg:gap-1 lg:overflow-visible lg:py-0">
        {entries.map((entry) => (
          <li key={entry.id} className="shrink-0">
            <RailLink entry={entry} isChosen={entry.id === chosen} />
          </li>
        ))}
        {!catalog &&
          [0, 1, 2, 3, 4, 5, 6, 7].map((index) => (
            <li key={index} className="shrink-0">
              <Bone className="h-11 w-32 rounded-pill lg:w-full" />
            </li>
          ))}
      </ul>
    </nav>
  )
}

function RailLink({
  entry: { id, label, picture },
  isChosen,
}: {
  entry: Entry
  isChosen: boolean
}) {
  const link = useRef<HTMLAnchorElement>(null)
  useEffect(() => {
    if (isChosen) link.current?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [isChosen])
  return (
    <Link
      ref={link}
      href={genrePath(id)}
      aria-current={isChosen ? 'page' : undefined}
      className={`flex min-h-11 items-center gap-2.5 rounded-pill py-1 pr-4 pl-1.5 font-display text-label font-bold whitespace-nowrap transition-colors focus-visible:outline-3 focus-visible:outline-cream lg:whitespace-normal ${isChosen ? 'bg-marquee text-ink' : 'text-cream-dim hover:bg-ink-soft hover:text-cream max-lg:bg-ink-soft'}`}
    >
      {hasAsset(picture) && (
        <img
          src={assetUrl(picture, 128)}
          alt=""
          loading="lazy"
          decoding="async"
          className="size-8 shrink-0 rounded-pill border-2 border-ink object-cover"
        />
      )}
      {label}
    </Link>
  )
}
