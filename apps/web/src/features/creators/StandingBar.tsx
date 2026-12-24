import type { StoryStanding } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { CreatorFace } from './CreatorFace.tsx'
import { fetchStanding } from './creatorsApi.ts'
import { GiftButton } from './GiftButton.tsx'
import { FollowButton, HeartButton } from './Toggles.tsx'
import { useLoaded } from './useLoaded.ts'

interface StandingBarProps {
  slug: string
  className?: string
}

/** Who made this story, and the ways to tell them it was good. */
export function StandingBar({ slug, className = '' }: StandingBarProps) {
  const { t } = useTranslation('create')
  const [standing] = useLoaded<StoryStanding>(() => fetchStanding(slug), slug)
  if (!standing || standing === 'failed') return null
  const { creator, hearts, isHearted, isFollowing, isMine, gift } = standing
  const here = `/s/${slug}`
  return (
    <section
      aria-label={t('creator.by')}
      className={`flex w-full flex-wrap items-center gap-3 rounded-card border-2 border-cream/15 bg-ink-soft/90 p-4 text-left ${className}`}
    >
      {creator && (
        <Link
          href={`/c/${creator.id}`}
          className="flex min-h-11 min-w-0 flex-1 basis-56 items-center gap-3 rounded-md hover:text-marquee focus-visible:outline-3 focus-visible:outline-cream"
        >
          <CreatorFace face={creator.face} />
          <span className="min-w-0">
            <span className="block text-caption text-cream-dim">{t('creator.by')}</span>
            <strong className="line-clamp-1 font-display text-lead">{creator.name}</strong>
            <span className="block text-caption text-cream-dim">
              {t('creator.followers', { count: creator.followers })}
            </span>
          </span>
        </Link>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {!isMine && <HeartButton slug={slug} hearts={hearts} isHearted={isHearted} />}
        {creator && !isMine && (
          <>
            <FollowButton creator={creator.id} isFollowing={isFollowing} here={here} />
            {gift && (
              <GiftButton creator={creator.id} name={creator.name} price={gift} here={here} />
            )}
          </>
        )}
        {isMine && (
          <p className="text-label text-cream-dim">{t('creator.mineHearts', { count: hearts })}</p>
        )}
      </div>
    </section>
  )
}
