import type { ListedStory } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { Sticker } from '../../ui/Sticker.tsx'
import { Shelf } from '../explore/Shelf.tsx'
import type { ListedQuery } from './listings.ts'
import { MadeCard } from './MadeCard.tsx'
import { useListed } from './useListed.ts'

const ON_SHELF = 12

interface MadeShelfProps extends ListedQuery {
  title?: string
  /** The page shows this one already. */
  without?: string
  /** Ends with the way to make one, and stays without any story too. */
  withCreate?: boolean
}

/** Stories other players made. Without any there is no empty shelf either. */
export function MadeShelf({ title, without, withCreate = false, ...query }: MadeShelfProps) {
  const { t } = useTranslation('create')
  const { stories } = useListed(query)
  return (
    <MadeRow
      title={title ?? t('wall.heading')}
      stories={stories.filter(({ slug }) => slug !== without)}
      all={{ href: '/community', label: t('wall.all') }}
      withCreate={withCreate}
    />
  )
}

export function MadeRow({
  title,
  stories,
  all,
  withCreate = false,
}: {
  title: string
  stories: readonly ListedStory[]
  all?: { href: string; label: string }
  withCreate?: boolean
}) {
  if (stories.length === 0 && !withCreate) return null
  return (
    <Shelf title={title} {...(all && { all })}>
      {stories.slice(0, ON_SHELF).map((story) => (
        <li key={story.slug}>
          <MadeCard story={story} />
        </li>
      ))}
      {withCreate && (
        <li>
          <CreateCard />
        </li>
      )}
    </Shelf>
  )
}

function CreateCard() {
  const { t } = useTranslation('create')
  return (
    <Link
      href="/create"
      className="flex aspect-[3/4] flex-col items-center justify-center gap-3 rounded-card border-3 border-dashed border-cream/30 p-4 text-center transition-colors hover:border-marquee hover:text-marquee focus-visible:outline-3 focus-visible:outline-cream"
    >
      <Sticker id="sticker.sparkles" size="lg" />
      <strong className="font-display text-title">{t('wall.create')}</strong>
      <span className="text-caption text-balance text-cream-dim">{t('wall.createHint')}</span>
    </Link>
  )
}
