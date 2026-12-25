import type { CatalogListResponse } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { MadeCard } from '../community/MadeCard.tsx'
import { useListed } from '../community/useListed.ts'
import { Shelf } from '../explore/Shelf.tsx'
import { StoryCard } from '../explore/StoryCard.tsx'
import { fetchFollowedPenNames } from './creatorsApi.ts'
import { penNameById } from './penNames.ts'
import { useLoaded } from './useLoaded.ts'

const ON_SHELF = 12

/** What the people somebody follows have made: other players first, then our own pen names. */
export function FollowedShelf({ catalog }: { catalog: CatalogListResponse }) {
  const { t } = useTranslation('create')
  const { stories } = useListed({ following: '1' })
  const [followed] = useLoaded<string[]>(fetchFollowedPenNames, 'followed')
  const ours = (Array.isArray(followed) ? followed : [])
    .flatMap((id) => penNameById(id)?.stories ?? [])
    .flatMap((story) => catalog.items.find(({ id }) => id === story) ?? [])
  if (stories.length + ours.length === 0) return null
  const theirs = stories.slice(0, ON_SHELF)
  return (
    <Shelf title={t('creator.fromFollowed')}>
      {theirs.map((story) => (
        <li key={story.slug}>
          <MadeCard story={story} />
        </li>
      ))}
      {ours.slice(0, ON_SHELF - theirs.length).map((item) => (
        <li key={item.id}>
          <StoryCard item={item} seasons={catalog.seasons} />
        </li>
      ))}
    </Shelf>
  )
}
