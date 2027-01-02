import { useTranslation } from 'react-i18next'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { lookOf, type ShownMeter } from './meters.ts'

/** Before the first answer: what the player is after, and what helps (rendered in-flow under HUD meters so it never overlaps on mobile). */
export function MeterGoals({ meters }: { meters: readonly ShownMeter[] }) {
  const { t } = useTranslation('solo')
  if (meters.length === 0) return null
  return (
    <section
      aria-label={t('meter.goals')}
      data-meter-goals
      className="pointer-events-none flex max-w-xs animate-pop-in flex-col gap-0.5 self-start rounded-md border border-marquee/75 bg-ink/90 px-3 py-1.5 shadow-stage backdrop-blur-xs"
    >
      <h2 className="font-display text-caption font-bold text-marquee">{t('meter.goals')}</h2>
      {meters.map((meter) => (
        <p key={meter.label} className="text-micro leading-snug text-cream/90">
          <span aria-hidden="true">{lookOf(meter)}</span>{' '}
          <strong className="font-display text-cream">{meter.label}</strong>
          {meter.about && ` ${keepThaiWords(meter.about)}`}
        </p>
      ))}
    </section>
  )
}
