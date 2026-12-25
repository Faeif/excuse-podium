import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'wouter'
import { CaseShelf } from '../features/cases/CaseShelf.tsx'
import { useCases } from '../features/cases/useCases.ts'
import { StoryPoster } from '../features/create/StoryPoster.tsx'
import { PlayerName } from '../features/solo/PlayerName.tsx'
import { SoloPlayLinks } from '../features/solo/SoloPlayLinks.tsx'
import { readSoloSave } from '../features/solo/soloSave.ts'
import { HeroBones } from '../ui/Bones.tsx'
import { buttonClass, StageFrame } from '../ui/index.ts'
import { NotFoundPage } from './NotFoundPage.tsx'

/** What a case is about, who is in it, and the way in. */
export function CasePage() {
  const { t } = useTranslation('solo')
  const { id = '' } = useParams<{ id: string }>()
  const cases = useCases()
  if (!Array.isArray(cases)) {
    return (
      <StageFrame wide>
        {cases === 'failed' ? (
          <p role="alert" className="py-16 text-center text-lead text-cream">
            {t('cases.failed')}
          </p>
        ) : (
          <HeroBones label={t('cases.loading')} />
        )}
      </StageFrame>
    )
  }
  const mystery = cases.find((shown) => shown.id === id)
  return mystery ? <Case key={id} mystery={mystery} /> : <NotFoundPage />
}

type Mystery = Extract<ReturnType<typeof useCases>, readonly unknown[]>[number]

function Case({ mystery }: { mystery: Mystery }) {
  const { t } = useTranslation('solo')
  const { id, endings, ...poster } = mystery
  const [found] = useState(() => readSoloSave(id).endings.length)
  return (
    <StoryPoster
      {...poster}
      badge={t('cases.badge')}
      note={t('cases.endings', { total: endings, found })}
      by={<PlayerName />}
      after={<CaseShelf without={id} title={t('cases.others')} />}
    >
      <SoloPlayLinks storyId={id} />
      <Link
        href={`/create/new?from=${id}`}
        className={`${buttonClass('ghost', 'lg')} max-sm:w-full`}
      >
        {t('cases.fromThis')}
      </Link>
    </StoryPoster>
  )
}
