import { hasAsset } from '@ep/assets'
import type { PenName } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { stagesIn } from '../../content.ts'
import { PosterBones } from '../../ui/Bones.tsx'
import { PosterLink } from '../../ui/PosterLink.tsx'
import { useCatalog } from '../catalog/useCatalog.ts'
import { StoryCard } from '../explore/StoryCard.tsx'
import { POSTER_GRID } from '../explore/StoryGrid.tsx'

/** Everything a pen name of ours has written: stories to play alone and places for a group. */
export function PenNameWorks({ pen: { stories } }: { pen: PenName }) {
  const { t, i18n } = useTranslation('create')
  const { catalog, status } = useCatalog()
  const stages = stagesIn(i18n.language).filter(({ spec }) => stories.includes(spec.id))
  const items = stories.flatMap((story) => catalog?.items.find(({ id }) => id === story) ?? [])
  return (
    <section aria-labelledby="works" className="flex flex-col gap-4">
      <h2 id="works" className="font-display text-heading font-black text-cream italic">
        {t('creator.works', { count: stories.length })}
      </h2>
      {status === 'loading' ? (
        <PosterBones label={t('wall.loading')} count={stories.length} className={POSTER_GRID} />
      ) : (
        <ul className={POSTER_GRID}>
          {stages.map(({ spec, text }) => (
            <li key={spec.id}>
              <PosterLink
                href={`/episodes/${spec.id}`}
                title={text.title}
                hook={text.tagline}
                backdrop={spec.backdrop}
                portrait={(() => {
                  const asset = spec.cast[0]?.asset ?? ''
                  return hasAsset(`${asset}.neutral`) ? `${asset}.neutral` : asset
                })()}
              />
            </li>
          ))}
          {items.map((item) => (
            <li key={item.id}>
              <StoryCard item={item} seasons={catalog?.seasons ?? []} />
            </li>
          ))}
        </ul>
      )}
      {status === 'error' && (
        <p role="alert" className="text-body text-cream-dim">
          {t('wall.failed')}
        </p>
      )}
    </section>
  )
}
