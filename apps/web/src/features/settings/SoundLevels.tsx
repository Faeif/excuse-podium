import { useTranslation } from 'react-i18next'
import { Slider } from '../../ui/Slider.tsx'
import { updatePreferences, usePreferences } from './preferencesStore.ts'

const LEVELS = [
  ['voiceVolume', 'voiceLabel'],
  ['sfxVolume', 'sfxLabel'],
  ['musicVolume', 'musicLabel'],
] as const

/** How loud voices, sounds and music are, each on its own. */
export function SoundLevels() {
  const { t } = useTranslation()
  const preferences = usePreferences()
  return (
    <div className="flex flex-col gap-4">
      {LEVELS.map(([key, label]) => {
        const percent = Math.round(preferences[key] * 100)
        return (
          <Slider
            key={key}
            label={t(`pages.settings.${label}`)}
            step={5}
            value={percent}
            text={`${percent}%`}
            onChange={(next) => updatePreferences({ [key]: next / 100 })}
          />
        )
      })}
    </div>
  )
}
