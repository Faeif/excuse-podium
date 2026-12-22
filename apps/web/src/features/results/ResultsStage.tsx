import type { RoomSnapshot } from '@ep/contracts'
import { motion, useReducedMotion } from 'motion/react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { Button } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { Pill } from '../../ui/Pill.tsx'
import { StageShell } from '../showtime/BroadcastChrome.tsx'

export interface ResultsStageProps {
  snapshot: RoomSnapshot
  stageTitle: string
  onPlayAgain?: () => Promise<void> | void
  onCloseRoom?: () => Promise<void> | void
}

export function ResultsStage({
  snapshot,
  stageTitle,
  onPlayAgain,
  onCloseRoom,
}: ResultsStageProps) {
  const { t } = useTranslation('host')
  const reducedMotion = useReducedMotion()
  const [busyAction, setBusyAction] = useState<'play' | 'close' | null>(null)

  const scoreMap = new Map(snapshot.scores.map((s) => [s.playerId, s]))
  const ranked = snapshot.players
    .filter((p) => p.role !== 'host')
    .map((player) => {
      const entry = scoreMap.get(player.id)
      return {
        player,
        aiScore: entry?.aiScore ?? 0,
        crowdScore: entry?.crowdScore ?? 0,
        totalScore: entry?.totalScore ?? 0,
        titles: entry?.titles ?? [],
      }
    })
    .sort(
      (a, b) =>
        b.totalScore - a.totalScore || b.aiScore - a.aiScore || a.player.seat - b.player.seat,
    )

  const podiumSlots = [
    {
      item: ranked[1],
      rank: 2,
      orderClass: 'order-2 md:order-1',
      heightClass: 'min-h-44',
      delay: 0.15,
    },
    {
      item: ranked[0],
      rank: 1,
      orderClass: 'order-1 md:order-2',
      heightClass: 'min-h-56',
      delay: 0.3,
    },
    { item: ranked[2], rank: 3, orderClass: 'order-3', heightClass: 'min-h-36', delay: 0.05 },
  ]

  const runAction = async (kind: 'play' | 'close', fn?: () => Promise<void> | void) => {
    if (!fn || busyAction) return
    setBusyAction(kind)
    try {
      await fn()
    } finally {
      setBusyAction(null)
    }
  }

  return (
    <StageShell stageTitle={stageTitle} showBackdrop>
      <div className="mx-auto flex w-full max-w-5xl flex-col items-center gap-6 px-4 py-6">
        <header className="flex flex-col items-center gap-2 text-center">
          <Pill tone="marquee">{t('results.badge')}</Pill>
          <h1 className="font-display text-display font-black italic text-cream md:text-heading">
            {t('results.heading')}
          </h1>
        </header>

        {ranked.length === 0 ? (
          <Card variant="stage" className="w-full max-w-xl p-8 text-center">
            <p className="text-lead text-cream-dim">{t('results.emptyScores')}</p>
          </Card>
        ) : (
          <div className="grid w-full grid-cols-1 items-end gap-4 md:grid-cols-3">
            {podiumSlots.map(({ item, rank, orderClass, heightClass, delay }) => {
              if (!item) return null
              const isWinner = rank === 1
              return (
                <motion.div
                  key={item.player.id}
                  className={orderClass}
                  initial={reducedMotion ? false : { opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: reducedMotion ? 0 : 0.35,
                    delay: reducedMotion ? 0 : delay,
                  }}
                >
                  <Card
                    variant="stage"
                    className={`flex flex-col justify-between gap-3 p-5 text-center ${heightClass} ${
                      isWinner ? 'border-marquee shadow-offset-onair' : 'border-ink-soft'
                    }`}
                  >
                    <div className="flex flex-col items-center gap-2">
                      <Pill tone={isWinner ? 'marquee' : rank === 2 ? 'saved' : 'chaos'}>
                        {isWinner ? t('results.championTag') : t('results.rankLabel', { rank })}
                      </Pill>
                      <h2 className="font-display text-title font-black text-cream">
                        {item.player.displayName}
                      </h2>
                    </div>

                    <div className="flex flex-col items-center gap-1">
                      <p className="font-display text-display font-black tabular-nums text-marquee">
                        {t('results.scorePoints', { score: item.totalScore })}
                      </p>
                      <p className="text-caption tabular-nums text-cream-dim">
                        {t('results.aiSplit', { ai: item.aiScore, crowd: item.crowdScore })}
                      </p>
                    </div>
                  </Card>
                </motion.div>
              )
            })}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {onPlayAgain && (
            <Button
              variant="primary"
              size="lg"
              disabled={busyAction !== null}
              onClick={() => void runAction('play', onPlayAgain)}
            >
              {t('results.playAgain')}
            </Button>
          )}
          <Link href="/episodes">
            <Button variant="secondary" size="lg">
              {t('results.changeStage')}
            </Button>
          </Link>
          {onCloseRoom && (
            <Button
              variant="danger"
              size="lg"
              disabled={busyAction !== null}
              onClick={() => void runAction('close', onCloseRoom)}
            >
              {busyAction === 'close' ? t('results.closing') : t('results.closeRoom')}
            </Button>
          )}
        </div>
      </div>
    </StageShell>
  )
}
