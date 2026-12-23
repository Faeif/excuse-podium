import type { SavedStory } from '@ep/contracts'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'wouter'
import { fetchMyStory } from '../features/create/madeStories.ts'
import { buttonClass, StageFrame } from '../ui/index.ts'
import { SoloPlayer } from './SoloPlayPage.tsx'

/** A creator playing their own unpublished story. */
export function DraftPlayPage() {
  const { id } = useParams<{ id: string }>()
  const { t } = useTranslation('solo')
  const [saved, setSaved] = useState<SavedStory | 'loading' | 'failed'>('loading')
  const home = `/create/${id}`

  useEffect(() => {
    let current = true
    fetchMyStory(id).then(
      (story) => current && setSaved(story),
      () => current && setSaved('failed'),
    )
    return () => {
      current = false
    }
  }, [id])

  if (typeof saved === 'object') return <SoloPlayer id={saved.slug} home={home} isDraft />
  return (
    <StageFrame>
      <div role="status" className="flex flex-col items-center gap-4 py-16 text-center">
        <p className="font-display text-title font-bold text-cream">{t(saved)}</p>
        {saved === 'failed' && (
          <Link href={home} className={buttonClass()}>
            {t('draft.back')}
          </Link>
        )}
      </div>
    </StageFrame>
  )
}
