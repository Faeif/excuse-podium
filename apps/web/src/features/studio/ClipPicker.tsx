import { hasAsset } from '@ep/assets'
import { clipName } from '@ep/contracts'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Choice } from '../../ui/Choice.tsx'
import { ClipDialog } from '../library/ClipDialog.tsx'
import { ownIn } from '../library/libraryApi.ts'
import { chosenLine, useStudioContext } from './studioContext.ts'

const NONE = ''

interface ClipPickerProps {
  value: string | undefined
  onPick: (clip: string | undefined) => void
}

/** Which of their clips plays before the line, and the way to film another. */
export function ClipPicker({ value, onPick }: ClipPickerProps) {
  const { t } = useTranslation('studio')
  const studio = useStudioContext()
  const { state, refresh } = studio.library
  const [isFilming, setFilming] = useState(false)
  const { backdrop } = chosenLine(studio).place
  const clips = ownIn(state).clips.map(({ id, name }) => ({ value: clipName(id), label: name }))
  const isLost = value !== undefined && clips.every((clip) => clip.value !== value)
  const options = [
    { value: NONE, label: t('clip.none') },
    ...clips,
    ...(isLost && typeof state === 'object' ? [{ value, label: t('clip.lost') }] : []),
  ]
  return (
    <div className="flex flex-col items-start gap-2">
      <Choice
        label={t('clip.label')}
        value={value ?? NONE}
        options={options}
        onPick={(next) => onPick(next || undefined)}
      />
      {state === 'signed-out' ? (
        <p className="text-small text-cream-dim">{t('clip.signIn')}</p>
      ) : (
        <Button size="sm" variant="secondary" onClick={() => setFilming(true)}>
          {t('clip.new')}
        </Button>
      )}
      {isFilming && hasAsset(backdrop) && (
        <ClipDialog
          place={backdrop}
          onFilmed={() => void refresh()}
          onPick={onPick}
          onClose={() => setFilming(false)}
        />
      )}
    </div>
  )
}
