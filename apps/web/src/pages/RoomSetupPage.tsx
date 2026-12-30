import { RoomCode } from '@ep/contracts'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams, useSearch } from 'wouter'
import { stageSpecs } from '../content.ts'
import { useSharedEpisode } from '../features/create/useSharedEpisode.ts'
import { RoomSetup } from '../features/room-setup/RoomSetup.tsx'
import { HeroBones } from '../ui/Bones.tsx'
import { IconHelp, IconX } from '../ui/ExploreIcons.tsx'
import { Button, StageFrame } from '../ui/index.ts'

export function RoomSetupPage() {
  const { t } = useTranslation()
  const params = useParams<{ code: string }>()
  const stageId = new URLSearchParams(useSearch()).get('stage')
  const official = stageSpecs.find(({ id }) => id === stageId)
  const code = RoomCode.safeParse(params.code?.toUpperCase())
  const [tutorialOpen, setTutorialOpen] = useState(false)
  return (
    <StageFrame>
      <div className="flex w-full flex-col gap-5 py-4">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <Link
              href="/episodes"
              className="inline-flex min-h-11 items-center font-display text-label font-bold text-cream-dim hover:text-cream"
            >
              {t('common.back')}
            </Link>
            <h1 className="font-display text-hero font-black italic">
              {t('pages.roomSetup.heading')}
            </h1>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setTutorialOpen(true)}
            className="gap-1.5 rounded-pill"
          >
            <IconHelp size={16} />
            {t('pages.roomSetup.tutorialButton')}
          </Button>
        </header>
        {stageId && !official ? (
          <CreatedEpisodeSetup slug={stageId} />
        ) : (
          <RoomSetup
            key={official?.id}
            initialStage={official?.id ?? stageSpecs[0]?.id ?? ''}
            previewCode={code.data}
          />
        )}
      </div>
      {tutorialOpen && <RoomTutorialModal onClose={() => setTutorialOpen(false)} />}
    </StageFrame>
  )
}

function RoomTutorialModal({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const steps = [
    {
      num: '1',
      title: t('pages.roomSetup.tutorialStep1Title'),
      body: t('pages.roomSetup.tutorialStep1Body'),
    },
    {
      num: '2',
      title: t('pages.roomSetup.tutorialStep2Title'),
      body: t('pages.roomSetup.tutorialStep2Body'),
    },
    {
      num: '3',
      title: t('pages.roomSetup.tutorialStep3Title'),
      body: t('pages.roomSetup.tutorialStep3Body'),
    },
  ]
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="room-tutorial-heading"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/85 p-4 backdrop-blur-sm"
    >
      <div className="flex w-full max-w-lg flex-col gap-4 rounded-card border-2 border-marquee/60 bg-ink-soft p-5 shadow-offset-onair">
        <div className="flex items-center justify-between gap-3">
          <h2
            id="room-tutorial-heading"
            className="font-display text-title font-black text-cream italic"
          >
            {t('pages.roomSetup.tutorialHeading')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="flex size-9 cursor-pointer items-center justify-center rounded-pill border border-cream/20 text-cream-dim hover:border-marquee hover:text-cream"
          >
            <IconX size={16} />
          </button>
        </div>
        <ol className="flex flex-col gap-3">
          {steps.map((step) => (
            <li
              key={step.num}
              className="flex items-start gap-3 rounded-md border border-cream/10 bg-ink p-3"
            >
              <span className="flex size-7 shrink-0 items-center justify-center rounded-pill bg-marquee font-display text-label font-black text-ink">
                {step.num}
              </span>
              <div className="flex min-w-0 flex-col gap-0.5">
                <strong className="font-display text-label font-bold text-cream">
                  {step.title}
                </strong>
                <p className="text-small text-cream-dim">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
        <Button onClick={onClose} className="w-full">
          {t('pages.roomSetup.tutorialGotIt')}
        </Button>
      </div>
    </div>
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
