import { evaluateCapFlood } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Sticker } from '../../ui/Sticker.tsx'

export function CapFloodBanner({
  capCount,
  threshold = 5,
}: {
  capCount: number
  threshold?: number
}) {
  const { t } = useTranslation('host')
  const decision = evaluateCapFlood(capCount, threshold)
  if (!decision.triggered) return null

  const lineKey =
    decision.lineIndex === 0
      ? 'partyExtras.capFlood.line0'
      : decision.lineIndex === 1
        ? 'partyExtras.capFlood.line1'
        : 'partyExtras.capFlood.line2'

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-3 rounded-card border-3 border-ink bg-onair px-4 py-2.5 text-paper shadow-offset-onair"
    >
      <Sticker id={decision.stickerId} size="sm" />
      <div className="min-w-0">
        <p className="font-display text-caption font-black tracking-wide uppercase">
          {t('partyExtras.capFlood.badge')} ({decision.capCount})
        </p>
        <p className="truncate font-display text-small font-bold">{t(lineKey)}</p>
      </div>
    </div>
  )
}
