import { RoomCode } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Link, useParams, useSearch } from 'wouter'
import { stages } from '../content.ts'
import { useSharedEpisode } from '../features/create/useSharedEpisode.ts'
import { RoomSetup } from '../features/room-setup/RoomSetup.tsx'
import { HeroBones } from '../ui/Bones.tsx'
import { Button, StageFrame } from '../ui/index.ts'

export function RoomSetupPage() {
  const { t } = useTranslation()
  const params = useParams<{ code: string }>()
  const stageId = new URLSearchParams(useSearch()).get('stage')
  const official = stages.find((s) => s.spec.id === stageId)
  const code = RoomCode.safeParse(params.code?.toUpperCase())
  return (
    <StageFrame>
      <div className="flex w-full flex-col gap-5 py-4">
        <header>
          <Link
            href="/episodes"
            className="inline-flex min-h-11 items-center font-display text-label font-bold text-cream-dim hover:text-cream"
          >
            {t('common.back')}
          </Link>
          <h1 className="font-display text-hero font-black italic">
            {t('pages.roomSetup.heading')}
          </h1>
        </header>
        {stageId && !official ? (
          <CreatedEpisodeSetup slug={stageId} />
        ) : (
          <RoomSetup
            key={official?.spec.id}
            initialStage={official?.spec.id ?? stages[0]?.spec.id ?? ''}
            previewCode={code.data}
          />
        )}
      </div>
    </StageFrame>
  )
}

function CreatedEpisodeSetup({ slug }: { slug: string }) {
  const { t } = useTranslation('create')
  const { loaded, retry } = useSharedEpisode(slug)
  if (loaded.status === 'ready') {
    return <RoomSetup initialStage={slug} createdEpisode={loaded.episode} />
  }
  if (loaded.status === 'loading') return <HeroBones label={t('shared.loading')} />
  return (
    <div role="alert" className="flex flex-col items-start gap-3">
      <p>{t(loaded.status === 'missing' ? 'shared.gone' : 'shared.failed')}</p>
      {loaded.status === 'failed' && <Button onClick={retry}>{t('shared.retry')}</Button>}
    </div>
  )
}
