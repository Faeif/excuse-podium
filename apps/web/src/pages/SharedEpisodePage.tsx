import type { SharedEpisode } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'wouter'
import { StoryPoster } from '../features/create/StoryPoster.tsx'
import { useSharedEpisode } from '../features/create/useSharedEpisode.ts'
import { Button, buttonClass } from '../ui/Button.tsx'
import { StageFrame } from '../ui/StageFrame.tsx'
import { NotFoundPage } from './NotFoundPage.tsx'

export function SharedEpisodePage() {
  const { slug } = useParams<{ slug: string }>()
  const { t } = useTranslation('create')
  const { loaded, retry } = useSharedEpisode(slug)

  if (loaded.status === 'missing') return <NotFoundPage />
  if (loaded.status === 'ready') return <EpisodePoster episode={loaded.episode} />
  return (
    <StageFrame>
      <div role="status" className="flex flex-col items-center gap-4 py-16 text-center">
        <p className="font-display text-title font-bold text-cream">
          {t(loaded.status === 'failed' ? 'shared.failed' : 'shared.loading')}
        </p>
        {loaded.status === 'failed' && <Button onClick={() => retry()}>{t('shared.retry')}</Button>}
      </div>
    </StageFrame>
  )
}

function EpisodePoster({ episode }: { episode: SharedEpisode }) {
  const { t } = useTranslation('create')
  const { text, cast, backdrop } = episode
  return (
    <StoryPoster
      title={text.title}
      tagline={text.tagline}
      note={text.situation}
      backdrop={backdrop}
      cast={cast.map(({ id, asset, role }) => ({
        id,
        portrait: asset,
        isLead: role === 'lead',
        name: text.cast[id]?.name ?? '',
        about: text.cast[id]?.bio ?? '',
      }))}
    >
      <Link href={`/room/new/setup?stage=${episode.shareSlug}`} className={buttonClass('primary')}>
        {t('shared.play')}
      </Link>
      <Link href="/create" className={buttonClass('secondary')}>
        {t('shared.makeYourOwn')}
      </Link>
    </StoryPoster>
  )
}
