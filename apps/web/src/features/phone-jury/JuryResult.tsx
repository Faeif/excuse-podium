import type { JuryStanding, RoomSnapshot } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'wouter'
import { Button } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { Pill } from '../../ui/Pill.tsx'

export function JuryResult({
  snapshot,
  playerId,
  standings,
  loading = false,
  errorText = null,
  onRetry,
  mySnipeCount = 0,
  mySnipeBonus = 0,
}: {
  snapshot: RoomSnapshot
  playerId: string
  standings: readonly JuryStanding[]
  loading?: boolean
  errorText?: string | null
  onRetry?: () => void
  mySnipeCount?: number
  mySnipeBonus?: number
}) {
  const { t } = useTranslation('phone')
  const [, setLocation] = useLocation()
  const me = standings.find((entry) => entry.playerId === playerId)
  const topStandings = standings.filter((entry) => entry.rankBonus > 0)
  const predictBonus = me?.predictBonus ?? 0
  const snipeBonus = me?.snipeBonus ?? mySnipeBonus
  const snipeCount = me?.snipeCount ?? mySnipeCount
  const totalBonus = me?.totalBonus ?? predictBonus + snipeBonus

  return (
    <Card variant="stage" className="flex flex-col gap-4">
      <div className="flex flex-col items-center gap-1 text-center">
        <span className="font-display text-caption font-extrabold text-marquee">
          {t('jury.result.eyebrow')}
        </span>
        <h1 className="font-display text-title font-black text-cream">{t('jury.result.title')}</h1>
        {me && me.totalBonus > 0 && (
          <Pill tone="marquee">{t('jury.result.rankLabel', { rank: me.rank })}</Pill>
        )}
      </div>

      {loading ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-card border-2 border-cream/20 bg-ink p-4 text-center text-small font-bold text-cream-dim"
        >
          {t('jury.result.loading')}
        </div>
      ) : errorText ? (
        <div
          role="alert"
          className="flex flex-col items-center gap-3 rounded-card border-2 border-onair bg-ink p-4 text-center"
        >
          <p className="text-small font-bold text-onair">{errorText}</p>
          {onRetry && (
            <Button size="sm" variant="secondary" onClick={onRetry}>
              {t('jury.result.retry')}
            </Button>
          )}
        </div>
      ) : (
        <>
          <div className="rounded-card border-3 border-ink bg-paper p-4 text-center text-ink shadow-offset-onair">
            <p className="font-display text-display font-black leading-none">
              {t('jury.result.totalBonus', { points: totalBonus })}
            </p>
            <div className="mt-3 flex flex-col gap-1 text-small font-bold">
              <p>
                {me?.predictCorrect
                  ? t('jury.result.predictHit', { points: snapshot.rules.points.predictCorrect })
                  : me?.predictedSeat !== null && me?.predictedSeat !== undefined
                    ? t('jury.result.predictMiss')
                    : t('jury.result.predictNone')}
              </p>
              {me && me.rankBonus > 0 && (
                <p>{t('jury.result.rankBonus', { points: me.rankBonus, rank: me.rank })}</p>
              )}
              <p>{t('jury.result.snipeSummary', { count: snipeCount, points: snipeBonus })}</p>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <h2 className="font-display text-label font-extrabold text-cream">
              {t('jury.result.leaderboardTitle')}
            </h2>
            {topStandings.length === 0 ? (
              <p className="text-caption text-cream-dim">{t('jury.result.emptyLeaderboard')}</p>
            ) : (
              <ol className="flex flex-col gap-1.5">
                {topStandings.map((entry) => {
                  const isMe = entry.playerId === playerId
                  return (
                    <li
                      key={entry.playerId}
                      className={`flex items-center justify-between gap-2 rounded-card border-2 px-3 py-2 ${
                        isMe
                          ? 'border-marquee bg-marquee/15 text-cream'
                          : 'border-cream/15 bg-ink text-cream-dim'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="font-display text-label font-black text-marquee">
                          #{entry.rank}
                        </span>
                        <span className="truncate font-display text-small font-bold">
                          {entry.displayName}
                        </span>
                      </span>
                      <span className="shrink-0 font-display text-label font-black text-saved">
                        +{entry.totalBonus}
                      </span>
                    </li>
                  )
                })}
              </ol>
            )}
          </div>
        </>
      )}

      <Button size="lg" variant="primary" onClick={() => setLocation('/episodes')}>
        {t('jury.result.backToEpisodes')}
      </Button>
    </Card>
  )
}
