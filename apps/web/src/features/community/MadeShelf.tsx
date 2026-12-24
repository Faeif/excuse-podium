import { useTranslation } from 'react-i18next'
import { Shelf } from '../explore/Shelf.tsx'
import { MadeCard } from './MadeCard.tsx'
import { useListed } from './useListed.ts'

const ON_SHELF = 12

/** The newest stories other players made. Without any there is no empty shelf either. */
export function MadeShelf() {
  const { t } = useTranslation('create')
  const { stories } = useListed()
  if (stories.length === 0) return null
  return (
    <Shelf title={t('wall.heading')} all={{ href: '/community', label: t('wall.all') }}>
      {stories.slice(0, ON_SHELF).map((story) => (
        <li key={story.slug}>
          <MadeCard story={story} />
        </li>
      ))}
    </Shelf>
  )
}
