import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { MadeCard } from '../features/community/MadeCard.tsx'
import { useListed } from '../features/community/useListed.ts'
import { WeeklyPromptBanner } from '../features/community/WeeklyPromptBanner.tsx'
import { POSTER_GRID } from '../features/explore/StoryGrid.tsx'
import { BY_ITSELF, useNear } from '../features/explore/useGrowingList.ts'
import { PosterBones } from '../ui/Bones.tsx'
import { Button, buttonClass, StageFrame } from '../ui/index.ts'

/** Every story that players made and a reviewer let through. */
export function CommunityPage() {
  const { t } = useTranslation('create')
  const { status, stories, next, loadMore } = useListed()
  const note = status === 'failed' ? status : status === 'ready' && stories.length === 0 && 'empty'
  const more = useCallback(() => void loadMore(), [loadMore])
  const end = useNear(
    more,
    next !== null && status === 'ready' && stories.length < BY_ITSELF,
    stories.length,
  )
  return (
    <StageFrame wide>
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
        <WeeklyPromptBanner />
        <ul className={POSTER_GRID}>
          {stories.map((story) => (
            <li key={story.slug}>
              <MadeCard story={story} />
            </li>
          ))}
        </ul>
        {status === 'loading' && (
          <PosterBones label={t('wall.loading')} count={14} className={POSTER_GRID} />
        )}
        <div ref={end} />
        {note && (
          <p role="status" className="py-8 text-center font-display text-lead text-cream-dim">
            {t(`wall.${note}`)}
          </p>
        )}
        {next && status !== 'loading' && (status === 'failed' || stories.length >= BY_ITSELF) && (
          <Button variant="secondary" className="self-center" onClick={() => void loadMore()}>
            {t('wall.more')}
          </Button>
        )}
      </div>
    </StageFrame>
  )
}
