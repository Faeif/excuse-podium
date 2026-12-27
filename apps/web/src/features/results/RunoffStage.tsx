import { type RoomSnapshot, SCORE_MAX_TOTAL, type TurnResponse } from '@ep/contracts'
import { motion, useReducedMotion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import { useServerCountdown } from '../../lib/useServerCountdown.ts'
import { Button } from '../../ui/Button.tsx'
import {
  CountdownBox,
  DefendantAvatar,
  StageShell,
  seatTheme,
} from '../showtime/BroadcastChrome.tsx'

const MAX_SCORE = SCORE_MAX_TOTAL

interface Finalist {
  player: RoomSnapshot['players'][number]
  totalScore: number
  quote?: string
}

function pickFinalists(
  { players, scores }: RoomSnapshot,
  turnResultsBySeat: Record<number, TurnResponse>,
): Finalist[] {
  return players
    .filter(({ role }) => role === 'defendant' || role === 'bot')
    .map((player) => ({
      player,
      totalScore: scores.find(({ playerId }) => playerId === player.id)?.totalScore ?? 0,
      quote: turnResultsBySeat[player.seat]?.transcript.trim(),
    }))
    .sort((a, b) => b.totalScore - a.totalScore || a.player.seat - b.player.seat)
    .slice(0, 2)
}

export interface RunoffStageProps {
  snapshot: RoomSnapshot
  stageTitle: string
  clockOffsetMs: number
  turnResultsBySeat: Record<number, TurnResponse>
  onAdvanceToResults?: (() => void) | undefined
}

export function RunoffStage({
  snapshot,
  stageTitle,
  clockOffsetMs,
  turnResultsBySeat,
  onAdvanceToResults,
}: RunoffStageProps) {
  const { t } = useTranslation('host')
  const { t: tCards } = useTranslation('cards')
  const countdown = useServerCountdown(snapshot.phaseEndsAt, clockOffsetMs)
  const [left, right] = pickFinalists(snapshot, turnResultsBySeat)

  return (
    <StageShell
      stageTitle={stageTitle}
      showBackdrop
      footer={
        <>
          <p className="text-lead text-cream-dim">{t('runoff.voteHint')}</p>
          {onAdvanceToResults && (
            <Button size="lg" onClick={onAdvanceToResults}>
              {t('runoff.toResultsCta')}
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col items-center gap-2 text-center">
        <p className="font-display text-lead font-bold text-marquee">{t('runoff.subtitle')}</p>
        <h1 className="font-display text-hero font-black italic text-cream">
          {t('runoff.heading')}
        </h1>
      </div>
      <div className="grid w-full items-center gap-6 md:grid-cols-[1fr_auto_1fr]">
        {left && <FinalistCard finalist={left} from={-60} />}
        <div className="flex flex-col items-center gap-3">
          <span className="font-display text-hero font-black italic text-marquee">
            {t('runoff.vs')}
          </span>
          {countdown !== null && (
            <CountdownBox
              seconds={countdown}
              srLabel={tCards('prep.seconds', { seconds: countdown })}
            />
          )}
        </div>
        {right && <FinalistCard finalist={right} from={60} />}
      </div>
    </StageShell>
  )
}

function FinalistCard({
  finalist: { player, totalScore, quote },
  from,
}: {
  finalist: Finalist
  from: number
}) {
  const { t } = useTranslation('host')
  const reducedMotion = useReducedMotion()
  const theme = seatTheme(player.seat)
  return (
    <motion.section
      initial={reducedMotion ? false : { x: from, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 220, damping: 18 }}
      className={`flex h-full flex-col items-center gap-3 rounded-lg border-4 bg-ink-soft p-6 text-center ${theme.frame}`}
    >
      <DefendantAvatar
        name={player.displayName}
        avatarId={player.avatarId}
        seat={player.seat}
        size="xl"
      />
      <h2 className="font-display text-display font-black break-words text-cream">
        {player.displayName}
      </h2>
      {quote && <p className="line-clamp-3 text-lead text-cream-dim">“{quote}”</p>}
      <p className="mt-auto font-display text-title font-black tabular-nums text-cream">
        {t('runoff.totalScore', { score: totalScore, max: MAX_SCORE })}
      </p>
    </motion.section>
  )
}
