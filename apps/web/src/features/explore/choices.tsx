import { assetUrl, hasAsset } from '@ep/assets'
import { type CatalogListResponse, STORY_MOODS, type StoryMood } from '@ep/contracts'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { pickLocale } from '../../components/StageLorePanels.tsx'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { Sticker } from '../../ui/Sticker.tsx'
import { libraryKey } from '../studio/library.ts'
import { FOR_YOU, genrePath } from './GenreRail.tsx'
import { Shelf } from './Shelf.tsx'
import type { Shelves } from './shelves.ts'

const MOOD_STICKER = {
  laugh: 'sticker.party',
  heart: 'sticker.heart',
  heat: 'sticker.fire',
  spooky: 'sticker.eye',
  wild: 'sticker.tornado',
} as const

/** What somebody feels like, one tap away. A second tap takes it back. */
export function MoodPicker({ chosen }: { chosen: StoryMood | undefined }) {
  const { t } = useTranslation()
  return (
    <nav
      aria-labelledby="moods"
      className="flex min-w-0 items-center gap-3 max-md:flex-col max-md:items-stretch max-md:gap-2"
    >
      <h2 id="moods" className="shrink-0 font-display text-label font-bold text-cream-dim">
        {t('pages.explore.moods')}
      </h2>
      <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] md:mx-0 md:px-1">
        {STORY_MOODS.map((mood) => {
          const isOn = mood === chosen
          return (
            <li key={mood} className="shrink-0">
              <Link
                href={isOn ? genrePath(FOR_YOU) : `/episodes?mood=${mood}`}
                replace={chosen !== undefined}
                aria-current={isOn ? 'true' : undefined}
                className={`flex min-h-11 items-center gap-2 rounded-pill border-2 py-1 pr-4 pl-2.5 font-display text-label font-bold transition-colors focus-visible:outline-3 focus-visible:outline-cream ${isOn ? 'border-marquee bg-marquee text-ink' : 'border-cream/20 bg-ink-soft text-cream hover:border-marquee'}`}
              >
                <Sticker id={MOOD_STICKER[mood]} size="xs" />
                {t(`mood.${mood}`)}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

export const useCharacterName = () => {
  const { t } = useTranslation('library')
  return (asset: string): string => t(libraryKey(asset) as never)
}

/** Whom to talk your way past. Whoever is in most stories comes first. */
export function FacesShelf({ items }: Pick<CatalogListResponse, 'items'>) {
  const { t } = useTranslation()
  const nameOf = useCharacterName()
  const faces = useMemo(() => {
    const count = new Map<string, number>()
    for (const { castAssetIds } of items)
      for (const id of new Set(castAssetIds)) count.set(id, (count.get(id) ?? 0) + 1)
    return [...count].filter(([id]) => hasAsset(id)).toSorted(([, a], [, b]) => b - a)
  }, [items])
  return (
    <Shelf title={t('pages.explore.faces')} hint={t('pages.explore.facesHint')} look="face">
      {faces.map(([id, count]) => (
        <li key={id}>
          <Link
            href={`/episodes?with=${encodeURIComponent(id)}`}
            className="group flex flex-col items-center gap-1.5 rounded-card py-1 text-center focus-visible:outline-3 focus-visible:outline-cream"
          >
            <span className="aspect-square w-full overflow-hidden rounded-pill border-3 border-cream/20 bg-ink-soft transition-colors group-hover:border-marquee">
              {hasAsset(id) && (
                <img
                  src={assetUrl(id, 256)}
                  alt=""
                  loading="lazy"
                  className="size-full translate-y-1/5 scale-140 object-cover object-top transition-transform group-hover:scale-150 motion-reduce:transition-none"
                />
              )}
            </span>
            <strong className="line-clamp-2 font-display text-caption text-balance text-cream">
              {keepThaiWords(nameOf(id))}
            </strong>
            <span className="text-caption text-cream-dim">
              {t('pages.explore.count', { count })}
            </span>
          </Link>
        </li>
      ))}
    </Shelf>
  )
}

/** Every genre at a glance, and how much there is of it. */
export function GenreTiles({ genres }: Pick<Shelves, 'genres'>) {
  const { t, i18n } = useTranslation()
  return (
    <section aria-labelledby="genre-tiles" className="flex flex-col gap-3">
      <h2
        id="genre-tiles"
        className="font-display text-title font-black text-cream italic sm:text-heading"
      >
        {t('pages.explore.genres')}
      </h2>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-5">
        {genres.map(({ season, items }) => {
          const place = (items.find(({ flagship }) => flagship) ?? items[0])?.primaryBackdropId
          return (
            <li key={season.id}>
              <Link
                href={genrePath(season.id)}
                className="group relative isolate flex aspect-[16/10] flex-col justify-end overflow-hidden rounded-card border-2 border-cream/15 bg-ink-soft p-3 transition-colors hover:border-marquee focus-visible:outline-3 focus-visible:outline-cream"
              >
                {place && hasAsset(place) && (
                  <img
                    src={assetUrl(place, 512)}
                    alt=""
                    loading="lazy"
                    className="absolute inset-0 -z-20 size-full object-cover transition-transform duration-normal group-hover:scale-105 motion-reduce:transition-none"
                  />
                )}
                <span className="absolute inset-0 -z-10 bg-gradient-to-t from-ink via-ink/70 to-transparent" />
                <strong className="font-display text-label leading-tight font-black text-balance text-cream sm:text-lead">
                  {keepThaiWords(pickLocale(i18n.language, season.titleTh, season.titleEn))}
                </strong>
                <span className="text-caption text-marquee">
                  {t('pages.explore.count', { count: items.length })}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
