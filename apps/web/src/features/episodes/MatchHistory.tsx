import type { HostedMatch } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { stagesIn } from '../../content.ts'
import type { SavedEpisode } from '../create/savedEpisodes.ts'

export function MatchHistory({
  matches,
  episodes,
}: {
  matches: HostedMatch[]
  episodes: SavedEpisode[]
}) {
  const { t, i18n } = useTranslation('create')
  const date = new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'medium' })
  const titleOf = (stageId: string) =>
    stagesIn(i18n.language).find((stage) => stage.spec.id === stageId)?.text.title ??
    episodes.find((episode) => episode.sharePath === `/shared/${stageId}`)?.title ??
    t('mine.historyCreated')

  return (
    <section aria-labelledby="match-history" className="flex flex-col gap-3">
      <h2 id="match-history" className="font-display text-heading font-bold">
        {t('mine.history')}
      </h2>
      {matches.length === 0 ? (
        <p className="text-body text-cream-dim">{t('mine.historyEmpty')}</p>
      ) : (
        <ul className="divide-y-2 divide-cream/10 rounded-card border-2 border-cream/15 bg-ink-soft px-4">
          {matches.map((match) => (
            <li
              key={match.id}
              className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6"
            >
              <div className="min-w-0">
                <p className="font-display text-lead font-bold break-words">
                  {titleOf(match.stage_id)}
                </p>
                <p className="text-label text-cream-dim">
                  {date.format(new Date(match.created_at))}
                </p>
              </div>
              <p className="min-w-0 text-body break-words text-marquee">
                {t('mine.historyWinner', { name: match.winner_name, score: match.winner_score })}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
