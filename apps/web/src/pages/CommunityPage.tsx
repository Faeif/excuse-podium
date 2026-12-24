import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { MadeCard } from '../features/community/MadeCard.tsx'
import { useListed } from '../features/community/useListed.ts'
import { Button, buttonClass, StageFrame } from '../ui/index.ts'

/** Every story that players made and a reviewer let through. */
export function CommunityPage() {
  const { t } = useTranslation('create')
  const { status, stories, next, loadMore } = useListed()
  const note = status === 'ready' ? stories.length === 0 && 'empty' : status
  return (
    <StageFrame>
      <div className="flex flex-col gap-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-title font-bold text-balance text-cream sm:text-display">
              {t('wall.heading')}
            </h1>
            <p className="mt-1 text-body text-cream-dim">{t('wall.subtitle')}</p>
          </div>
          <Link href="/create" className={buttonClass()}>
            {t('wall.create')}
          </Link>
        </header>
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">
          {stories.map((story) => (
            <li key={story.slug}>
              <MadeCard story={story} />
            </li>
          ))}
        </ul>
        {note && (
          <p role="status" className="py-8 text-center font-display text-lead text-cream-dim">
            {t(`wall.${note}`)}
          </p>
        )}
        {next && status !== 'loading' && (
          <Button variant="secondary" className="self-center" onClick={() => void loadMore()}>
            {t('wall.more')}
          </Button>
        )}
      </div>
    </StageFrame>
  )
}
