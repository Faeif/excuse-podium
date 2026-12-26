import { useTranslation } from 'react-i18next'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { lookOf, type ShownMeter } from './meters.ts'

/** Before the first answer: what the player is after, and what helps. */
export function MeterGoals({ meters }: { meters: readonly ShownMeter[] }) {
  const { t } = useTranslation('solo')
  if (meters.length === 0) return null
  return (
    <section
      aria-label={t('meter.goals')}
      data-meter-goals
      className="flex max-w-xl animate-pop-in flex-col gap-1 rounded-md border-2 border-marquee bg-ink/90 px-4 py-2"
    >
      <h2 className="font-display text-label font-bold text-marquee">{t('meter.goals')}</h2>
      {meters.map((meter) => (
        <p key={meter.label} className="text-small text-cream">
          <span aria-hidden="true">{lookOf(meter)}</span>{' '}
          <strong className="font-display">{meter.label}</strong>
          {meter.about && ` ${keepThaiWords(meter.about)}`}
        </p>
      ))}
    </section>
  )
}
