import type { ListedStory } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Shelf } from '../explore/Shelf.tsx'
import type { ListedQuery } from './listings.ts'
import { MadeCard } from './MadeCard.tsx'
import { useListed } from './useListed.ts'

const ON_SHELF = 12

interface MadeShelfProps extends ListedQuery {
  title?: string
  /** The page shows this one already. */
  without?: string
}

/** Stories other players made. Without any there is no empty shelf either. */
export function MadeShelf({ title, without, ...query }: MadeShelfProps) {
  const { t } = useTranslation('create')
  const { stories } = useListed(query)
  return (
    <MadeRow
      title={title ?? t('wall.heading')}
      stories={stories.filter(({ slug }) => slug !== without)}
      all={{ href: '/community', label: t('wall.all') }}
    />
  )
}

export function MadeRow({
  title,
  stories,
  all,
}: {
  title: string
  stories: readonly ListedStory[]
  all?: { href: string; label: string }
}) {
  if (stories.length === 0) return null
  return (
    <Shelf title={title} {...(all && { all })}>
      {stories.slice(0, ON_SHELF).map((story) => (
        <li key={story.slug}>
          <MadeCard story={story} />
        </li>
      ))}
    </Shelf>
  )
}
