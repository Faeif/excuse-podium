import type { JuryStanding } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Card } from '../../ui/Card.tsx'
import { Pill } from '../../ui/Pill.tsx'

/** The jurors who earned a bonus this round. Nothing when nobody did. */
export function JuryLeaderboardCard({ standings }: { standings: readonly JuryStanding[] }) {
  const { t } = useTranslation('host')
  const top3 = standings.filter(({ totalBonus }) => totalBonus > 0).slice(0, 3)
  const bestBet = top3.find(({ predictCorrect }) => predictCorrect)?.displayName
  if (top3.length === 0) return null

  return (
    <Card variant="stage" className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-label font-extrabold text-marquee">
          {t('partyExtras.juryLeaderboard.title')}
        </h2>
        {bestBet && (
          <Pill tone="saved">{t('partyExtras.juryLeaderboard.bestBet', { name: bestBet })}</Pill>
        )}
      </div>
      <ol className="flex flex-col gap-1.5">
        {top3.map((entry) => (
          <li
            key={entry.playerId}
            className="flex items-center justify-between gap-2 rounded-card border-2 border-cream/15 bg-ink px-3 py-2"
          >
            <span className="flex min-w-0 items-center gap-2">
              <span className="font-display text-label font-black text-marquee">#{entry.rank}</span>
              <span className="truncate font-display text-small font-bold text-cream">
                {entry.displayName}
              </span>
            </span>
            <span className="shrink-0 font-display text-label font-black tabular-nums text-saved">
              {t('partyExtras.juryLeaderboard.bonusLabel', { points: entry.totalBonus })}
            </span>
          </li>
        ))}
      </ol>
    </Card>
  )
}
