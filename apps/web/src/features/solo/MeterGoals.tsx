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
      className="pointer-events-none fixed top-16 left-3 z-20 flex max-w-xs animate-pop-in flex-col gap-0.5 rounded-md border-2 border-marquee/85 bg-ink/90 px-3 py-1.5 shadow-stage backdrop-blur-xs md:top-18 md:left-5"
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
