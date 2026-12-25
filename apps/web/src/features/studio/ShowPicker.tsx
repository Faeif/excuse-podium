import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ThingPicture } from '../../stage/ThingPicture.tsx'
import { Button } from '../../ui/Button.tsx'
import { LibraryPicker } from './LibraryPicker.tsx'

/** What is held up large while the line is said. */
export function ShowPicker({
  value,
  onPick,
}: {
  value: string | undefined
  onPick: (asset: string | undefined) => void
}) {
  const { t } = useTranslation('studio')
  const [isPicking, setPicking] = useState(false)
  return (
    <fieldset className="flex min-w-0 flex-wrap items-center gap-2">
      <legend className="mb-1 font-display text-caption font-bold text-cream-dim">
        {t('show.label')}
      </legend>
      {value && (
        <span aria-hidden="true" className="flex h-12">
          <ThingPicture thing={{ asset: value, flat: true }} />
        </span>
      )}
      <Button size="sm" variant="secondary" onClick={() => setPicking(true)}>
        {t(value ? 'show.change' : 'show.pick')}
      </Button>
      {value && (
        <Button size="sm" variant="ghost" onClick={() => onPick(undefined)}>
          {t('show.none')}
        </Button>
      )}
      {isPicking && (
        <LibraryPicker
          kind="thing"
          {...(value && { value })}
          onPick={onPick}
          onClose={() => setPicking(false)}
        />
      )}
    </fieldset>
  )
}
