import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { buttonClass } from '../../ui/Button.tsx'
import { dropSoloTurn, readSoloSave } from './soloSave.ts'
import { storyPath } from './storyPath.ts'

/** The way into a one-player story: no room and no sign-in. */
interface SoloPlayLinksProps {
  storyId: string
  /** The part that has to be finished first. */
  after?: { id: string; title: string } | undefined
}

export function SoloPlayLinks({ storyId, after }: SoloPlayLinksProps) {
  const { t } = useTranslation('solo')
  const href = `/stories/${storyId}/play`
  const unfinished = readSoloSave(storyId).turn !== undefined
  if (after && !unfinished && readSoloSave(after.id).endings.length === 0) {
    return (
      <div className="flex w-full flex-col items-start gap-2">
        <p className="text-body text-cream">🔒 {t('parts.first', { title: after.title })}</p>
        <Link
          href={storyPath(after.id)}
          className={`${buttonClass('primary', 'lg')} max-sm:w-full`}
        >
          {t('parts.goFirst')}
        </Link>
      </div>
    )
  }
  return (
    <>
      <Link href={href} className={`${buttonClass('primary', 'lg')} max-sm:w-full`}>
        {t(unfinished ? 'resume' : 'play')}
      </Link>
      {unfinished && (
        <Link
          href={href}
          onClick={() => dropSoloTurn(storyId)}
          className={`${buttonClass('secondary', 'lg')} max-sm:w-full`}
        >
          {t('startOver')}
        </Link>
      )}
    </>
  )
}
