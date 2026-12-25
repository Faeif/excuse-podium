import type { ListedStory } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { posed } from '../../stage/posed.ts'
import { Pill } from '../../ui/Pill.tsx'
import { PosterLink } from '../../ui/PosterLink.tsx'
import { CreatorFace } from '../creators/CreatorFace.tsx'

export function MadeCard({ story, isPinned = false }: { story: ListedStory; isPinned?: boolean }) {
  const { t } = useTranslation('create')
  const { slug, title, tagline, backdrop, portrait, pose, minutes, adult, creator } = story
  const facts = [
    minutes > 0 && t('wall.minutes', { count: minutes }),
    story.plays > 0 && t('wall.plays', { count: story.plays }),
    story.hearts > 0 && `♥ ${story.hearts}`,
  ].filter(Boolean)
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
      {adult && (
        <span className="absolute top-2 left-2">
          <Pill tone="onair">{t('age.badge')}</Pill>
        </span>
      )}
      {isPinned && (
        <span className="absolute top-2 right-2">
          <Pill tone="marquee">{t('creator.pinned')}</Pill>
        </span>
      )}
      {facts.length > 0 && (
        <span className="absolute bottom-2 left-2 max-w-[calc(100%-1rem)] rounded-pill bg-cream px-2 py-0.5 font-display text-caption font-bold text-ink">
          {facts.join(' · ')}
        </span>
      )}
    </PosterLink>
  )
}
