import type { ListedStory } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { EngagementPill } from '../../components/EngagementPill.tsx'
import { posed } from '../../stage/posed.ts'
import { Pill } from '../../ui/Pill.tsx'
import { PosterLink } from '../../ui/PosterLink.tsx'
import { CreatorFace } from '../creators/CreatorFace.tsx'

export function MadeCard({ story, isPinned = false }: { story: ListedStory; isPinned?: boolean }) {
  const { t } = useTranslation('create')
  const { slug, title, tagline, backdrop, portrait, pose, minutes, adult, creator } = story
  const facts = [
    minutes > 0 && t('wall.minutes', { count: minutes }),
    story.hearts > 0 && `♥ ${story.hearts}`,
  ].filter(Boolean)
  const engagementTurns = (story.turns ?? 0) > 0 ? story.turns : story.plays

  return (
    <PosterLink
      href={`/s/${slug}`}
      title={title}
      hook={tagline}
      backdrop={backdrop}
      portrait={posed(portrait, pose)}
      by={creator && t('creator.byName', { name: creator.name })}
      face={creator && <CreatorFace {...creator} className="size-6" />}
    >
      {(adult || isPinned) && (
        <div className="pointer-events-none absolute inset-x-2 top-2 flex items-start justify-between gap-1.5">
          {adult ? <Pill tone="onair">{t('age.badge')}</Pill> : <span />}
          {isPinned && (
            <span className="ml-auto shrink-0">
              <Pill tone="marquee">{t('creator.pinned')}</Pill>
            </span>
          )}
        </div>
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-ink/90 via-ink/35 to-transparent"
      />
      <div className="pointer-events-none absolute inset-x-2 bottom-2 flex items-end justify-between gap-1.5">
        {facts.length > 0 ? (
          <span className="min-w-0 truncate rounded-pill bg-cream px-2 py-0.5 font-display text-caption font-bold text-ink">
            {facts.join(' · ')}
          </span>
        ) : (
          <span />
        )}
        <EngagementPill turns={engagementTurns} />
      </div>
    </PosterLink>
  )
}
