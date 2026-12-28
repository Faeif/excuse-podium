import { useTranslation } from 'react-i18next'
import { Choice } from '../../ui/Choice.tsx'
import { Switch } from '../../ui/Switch.tsx'
import {
  EFFECT_LEVELS,
  TEXT_SPEEDS,
  updatePreferences,
  usePreferences,
} from './preferencesStore.ts'

/** How fast a story's lines come up and whether they move on by themselves. */
export function StoryPace() {
  const { t } = useTranslation('solo')
  const { textSpeed, autoPlay, effects } = usePreferences()
  return (
    <div className="flex flex-col gap-4">
      <Choice
        label={t('pace.speed')}
        value={textSpeed}
        options={TEXT_SPEEDS.map((value) => ({ value, label: t(`pace.${value}`) }))}
        onPick={(next) => updatePreferences({ textSpeed: next })}
      />
      <Choice
        label={t('pace.effects')}
        value={effects}
        options={EFFECT_LEVELS.map((value) => ({ value, label: t(`pace.effect.${value}`) }))}
        onPick={(next) => updatePreferences({ effects: next })}
      />
      <Switch isOn={autoPlay} onChange={(next) => updatePreferences({ autoPlay: next })}>
        <span className="block font-display text-body font-bold text-cream">{t('pace.auto')}</span>
        <span className="text-small text-cream-dim">{t('pace.autoHint')}</span>
      </Switch>
    </div>
  )
}
