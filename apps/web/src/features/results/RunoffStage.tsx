import type { RoomSnapshot, TurnResponse } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { Pill } from '../../ui/Pill.tsx'
import { StageShell } from '../showtime/BroadcastChrome.tsx'

export interface RunoffStageProps {
  snapshot: RoomSnapshot
  stageTitle: string
  turnResultsBySeat: Record<number, TurnResponse>
  onAdvanceToResults?: () => void
}

export function RunoffStage({
  snapshot,
  stageTitle,
  turnResultsBySeat,
  onAdvanceToResults,
}: RunoffStageProps) {
  const { t } = useTranslation('host')
  const scoreMap = new Map(snapshot.scores.map((s) => [s.playerId, s]))
  const finalists = snapshot.players
    .filter((p) => p.role === 'defendant' || p.role === 'bot')
    .map((p) => {
      const score = scoreMap.get(p.id)
      const turn = turnResultsBySeat[p.seat]
      return {
        player: p,
        aiScore: score?.aiScore ?? 0,
        totalScore: score?.totalScore ?? 0,
        quote: turn?.transcript?.trim() || t('runoff.quoteFallback'),
      }
    })
    .sort((a, b) => b.aiScore - a.aiScore || a.player.seat - b.player.seat)
    .slice(0, 2)

  return (
    <StageShell stageTitle={stageTitle} showBackdrop>
      <div className="mx-auto flex w-full max-w-5xl flex-col items-center gap-6 px-4 py-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <Pill tone="onair">{t('runoff.badge')}</Pill>
          <h1 className="font-display text-display font-black italic text-cream md:text-heading">
            {t('runoff.heading')}
          </h1>
          <p className="max-w-2xl text-lead text-cream-dim">{t('runoff.subtitle')}</p>
        </div>

        <div className="grid w-full grid-cols-1 items-stretch gap-4 md:grid-cols-11">
          {finalists[0] && (
            <Card
              variant="stage"
              className="flex flex-col justify-between gap-4 border-marquee p-6 md:col-span-5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-title font-black text-cream">
                  {finalists[0].player.displayName}
                </span>
                <Pill tone="marquee">
                  {t('runoff.scoreLabel', { score: finalists[0].totalScore })}
                </Pill>
              </div>
              <blockquote className="rounded-md border-2 border-ink bg-ink p-4 font-display text-lead font-bold text-cream">
                “{finalists[0].quote}”
              </blockquote>
            </Card>
          )}

          <div className="flex items-center justify-center md:col-span-1">
            <span className="flex size-16 items-center justify-center rounded-pill border-3 border-ink bg-onair font-display text-title font-black italic text-cream shadow-offset-marquee">
              {t('runoff.vs')}
            </span>
          </div>

          {finalists[1] && (
            <Card
              variant="stage"
              className="flex flex-col justify-between gap-4 border-saved p-6 md:col-span-5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-title font-black text-cream">
                  {finalists[1].player.displayName}
                </span>
                <Pill tone="saved">
                  {t('runoff.scoreLabel', { score: finalists[1].totalScore })}
                </Pill>
              </div>
              <blockquote className="rounded-md border-2 border-ink bg-ink p-4 font-display text-lead font-bold text-cream">
                “{finalists[1].quote}”
              </blockquote>
            </Card>
          )}
        </div>

        {onAdvanceToResults && (
          <Button variant="primary" size="lg" onClick={onAdvanceToResults}>
            {t('runoff.toResultsCta')}
          </Button>
        )}
      </div>
    </StageShell>
  )
}
