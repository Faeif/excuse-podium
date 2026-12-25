import type { CatalogListResponse, CreatorRanking, PopularStories } from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { CreatorFace } from '../creators/CreatorFace.tsx'
import { fetchCreators, fetchPopular } from '../creators/creatorsApi.ts'
import { useLoaded } from '../creators/useLoaded.ts'
import { Shelf } from './Shelf.tsx'
import { StoryCard } from './StoryCard.tsx'

/** Fewer than this is no ranking. */
const RANKED = 3

/** What people really play these days, in order. Stays away while too few people play. */
export function PopularShelf({ catalog }: { catalog: CatalogListResponse }) {
  const { t } = useTranslation()
  const [popular] = useLoaded<PopularStories>(fetchPopular, 'popular')
  if (!popular || popular === 'failed') return null
  const stories = popular.flatMap(({ id }) => catalog.items.find((item) => item.id === id) ?? [])
  if (stories.length < RANKED) return null
  return (
    <Shelf title={t('pages.explore.popular')} hint={t('pages.explore.popularHint')}>
      {stories.map((item, at) => (
        <li key={item.id}>
          <StoryCard item={item} rank={at + 1} />
        </li>
      ))}
    </Shelf>
  )
}

export function CreatorsShelf() {
  const { t, i18n } = useTranslation('create')
  const locale = normalizeLocale(i18n.language)
  const [creators] = useLoaded<CreatorRanking>(() => fetchCreators(locale), locale)
  if (!creators || creators === 'failed' || creators.length === 0) return null
  return (
    <Shelf title={t('creator.shelf')} look="wide">
      {creators.map(({ id, name, face, frame, stories, followers }) => (
        <li key={id}>
          <Link
            href={`/c/${id}`}
            className="flex items-center gap-4 rounded-card border-2 border-cream/15 bg-ink-soft p-3 transition-colors hover:border-marquee focus-visible:outline-3 focus-visible:outline-cream"
          >
            <CreatorFace face={face} frame={frame} className="size-20" />
            <span className="min-w-0">
              <strong className="line-clamp-1 font-display text-title text-cream">{name}</strong>
              <span className="text-caption text-cream-dim">
                {t('creator.works', { count: stories })} ·{' '}
                {t('creator.followers', { count: followers })}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </Shelf>
  )
}
