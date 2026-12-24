import { useTranslation } from 'react-i18next'
import { updatePreferences, usePreferences } from '../settings/preferencesStore.ts'

/** Whether the AI lays out a plan and waits, or gets going right away. */
export function PlanFirst() {
  const { t } = useTranslation('studio')
  const { chatMode } = usePreferences()
  const isOn = chatMode === 'plan'
  return (
    <button
      type="button"
      aria-pressed={isOn}
      onClick={() => updatePreferences({ chatMode: isOn ? 'auto' : 'plan' })}
      className="min-h-11 shrink-0 cursor-pointer rounded-pill border-2 border-cream/20 px-3 text-caption text-cream-dim transition-colors hover:text-cream focus-visible:outline-3 focus-visible:outline-cream aria-pressed:border-marquee aria-pressed:text-marquee"
    >
      {isOn && <span aria-hidden="true">✓ </span>}
      {t('chat.planFirst')}
    </button>
  )
}
