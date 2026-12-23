import type { EpisodeActivity } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { stages } from '../../content.ts'
import { Card } from '../../ui/Card.tsx'
import { Pill } from '../../ui/Pill.tsx'

export function ActivityPanel({ activity }: { activity: EpisodeActivity }) {
  const { t, i18n } = useTranslation('create')
  const date = new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'medium' })
  const stage = (id: string) =>
    stages.find((s) => s.spec.id === id)?.text.title ?? t('wizard.customStage')
  return (
    <div className="grid min-w-0 gap-4 md:grid-cols-2">
      <Card variant="surface" className="min-w-0 p-4">
        <h3 className="font-display text-lead font-bold text-marquee">{t('wizard.history')}</h3>
        {!activity.history.length && (
          <p className="text-body text-cream-dim">{t('wizard.noHistory')}</p>
        )}
        <ul className="divide-y divide-cream/20">
          {activity.history.map((match) => (
            <li key={match.id} className="py-3 wrap-anywhere">
              <p className="text-label text-cream-dim">
                {stage(match.stage_id)} · {date.format(new Date(match.created_at))}
              </p>
              <p className="text-body font-bold text-cream">
                {t('wizard.winner', { name: match.winner_name, score: match.winner_score })}
              </p>
            </li>
          ))}
        </ul>
      </Card>
      <Card variant="surface" className="min-w-0 p-4">
        <h3 className="font-display text-lead font-bold text-marquee">{t('wizard.endings')}</h3>
        {!activity.endings.length && (
          <p className="text-body text-cream-dim">{t('wizard.noEndings')}</p>
        )}
        <ul className="divide-y divide-cream/20">
          {activity.endings.map((e) => (
            <li
              key={JSON.stringify([e.stage_id, e.ending_key])}
              className="flex flex-wrap items-center justify-between gap-2 py-3"
            >
              <p className="text-label text-cream-dim">
                {stage(e.stage_id)} · {date.format(new Date(e.unlocked_at))}
              </p>
              <Pill tone="saved" className="max-w-full wrap-anywhere">
                {e.ending_key}
              </Pill>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
