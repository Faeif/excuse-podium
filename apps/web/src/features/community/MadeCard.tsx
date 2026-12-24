import type { ListedStory } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Pill } from '../../ui/Pill.tsx'
import { PosterLink } from '../../ui/PosterLink.tsx'

export function MadeCard({ story }: { story: ListedStory }) {
  const { t } = useTranslation('create')
  const { slug, title, tagline, backdrop, portrait, adult, plays } = story
  return (
    <PosterLink
      href={`/s/${slug}`}
      title={title}
      hook={tagline}
      backdrop={backdrop}
      portrait={portrait}
    >
      {adult && (
        <span className="absolute top-2 left-2">
          <Pill tone="onair">{t('age.badge')}</Pill>
        </span>
      )}
      {plays > 0 && (
        <span className="absolute bottom-2 left-2 rounded-pill bg-cream px-2 py-0.5 font-display text-caption font-bold text-ink">
          {t('wall.plays', { count: plays })}
        </span>
      )}
    </PosterLink>
  )
}
