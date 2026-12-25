import type { PlanView } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Meter } from '../../ui/Meter.tsx'

/** How much of something is used up, or only how much was used when there is no end to it. */
export function Allowance({ label, used, limit }: { label: string } & PlanView['stories']) {
  const { t } = useTranslation('settings')
  if (limit !== null)
    return (
      <Meter label={label} value={used} max={limit} tone={used >= limit ? 'onair' : 'marquee'} />
    )
  return (
    <p className="flex justify-between gap-3 font-display text-label font-bold text-cream">
      {label}
      <span className="text-marquee tabular-nums">{t('plan.noLimit', { used })}</span>
    </p>
  )
}
