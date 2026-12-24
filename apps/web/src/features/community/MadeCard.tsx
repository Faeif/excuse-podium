import type { ListedStory } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Pill } from '../../ui/Pill.tsx'
import { PosterLink } from '../../ui/PosterLink.tsx'

export function MadeCard({ story, isPinned = false }: { story: ListedStory; isPinned?: boolean }) {
  const { t } = useTranslation('create')
  const { slug, title, tagline, backdrop, portrait, adult, plays, hearts, creator } = story
  return (
    <PosterLink
      href={`/s/${slug}`}
      title={title}
      hook={tagline}
      backdrop={backdrop}
      portrait={portrait}
      by={creator && t('creator.byName', { name: creator.name })}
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
      {(plays > 0 || hearts > 0) && (
        <span className="absolute bottom-2 left-2 flex gap-2 rounded-pill bg-cream px-2 py-0.5 font-display text-caption font-bold text-ink">
          {plays > 0 && t('wall.plays', { count: plays })}
          {hearts > 0 && <span>♥ {hearts}</span>}
        </span>
      )}
    </PosterLink>
  )
}
