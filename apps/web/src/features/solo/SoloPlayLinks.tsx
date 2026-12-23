import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { buttonClass } from '../../ui/Button.tsx'
import { dropSoloTurn, readSoloSave } from './soloSave.ts'

/** The way into a one-player story: no room and no sign-in. */
export function SoloPlayLinks({ storyId }: { storyId: string }) {
  const { t } = useTranslation('solo')
  const href = `/stories/${storyId}/play`
  const unfinished = readSoloSave(storyId).turn !== undefined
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
