import { useTranslation } from 'react-i18next'
import { Splitter } from '../../ui/Splitter.tsx'
import { DOCK, updatePreferences, usePreferences } from '../settings/preferencesStore.ts'

/** Between the stage and what is under it. */
export function DockEdge() {
  const { t } = useTranslation('studio')
  const { studioDock } = usePreferences()
  return (
    <Splitter
      label={t('bar.dockHeight')}
      axis="y"
      value={studioDock}
      {...DOCK}
      onChange={(next) => updatePreferences({ studioDock: next })}
    />
  )
}
