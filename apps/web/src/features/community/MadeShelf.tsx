import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { buttonClass } from '../../ui/Button.tsx'
import { MadeCard } from './MadeCard.tsx'
import { useListed } from './useListed.ts'

const ON_SHELF = 6

/** The newest stories other players made. Without any there is no empty shelf either. */
export function MadeShelf() {
  const { t } = useTranslation('create')
  const { stories } = useListed()
  if (stories.length === 0) return null
  return (
    <section aria-labelledby="made-shelf">
      <header className="mb-4 flex items-center justify-between gap-3">
        <h2 id="made-shelf" className="font-display text-title font-bold text-cream">
          {t('wall.heading')}
        </h2>
        <Link href="/community" className={buttonClass('secondary', 'sm')}>
          {t('wall.all')}
        </Link>
      </header>
      <ul className="grid grid-flow-col gap-4 max-lg:-mx-4 max-lg:snap-x max-lg:auto-cols-[42%] max-lg:overflow-x-auto max-lg:px-4 max-lg:py-2 sm:max-lg:auto-cols-[24%] lg:grid-flow-row lg:grid-cols-6">
        {stories.slice(0, ON_SHELF).map((story) => (
          <li key={story.slug} className="snap-start">
            <MadeCard story={story} />
          </li>
        ))}
      </ul>
    </section>
  )
}
