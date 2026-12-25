import type { GameRules, RoomSnapshot, TurnResponse } from '@ep/contracts'
import { motion, useReducedMotion } from 'motion/react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import { GoalReveal } from '../apart/SecretGoals.tsx'
import {
  DefendantAvatar,
  defendantAvatarUrl,
  StageShell,
  seatTheme,
} from '../showtime/BroadcastChrome.tsx'
import { type RoundAward, roundAwards } from './awards.ts'
import { type RankedSpeaker, rankSpeakers } from './rankSpeakers.ts'
import { ScoreSplit } from './ScoreSplit.tsx'

const ENTRANCE = { type: 'spring', stiffness: 220, damping: 20 } as const
const AWARD_STICKER = {
  troublemaker: 'sticker.tornado',
  sniper: 'sticker.eye',
  daredevil: 'sticker.fire',
} as const

export interface ResultsStageProps {
  snapshot: RoomSnapshot
  stageTitle: string
  turnResultsBySeat: Record<number, TurnResponse>
  /** Left out for people who only watch. */
  host?: ResultsHost | undefined
}

export type ResultsHost = {
  playAgain: () => Promise<void>
  closeRoom?: () => Promise<void>
}

export function ResultsStage({ snapshot, stageTitle, turnResultsBySeat, host }: ResultsStageProps) {
  const { t } = useTranslation('host')
  const [champion, ...others] = rankSpeakers(snapshot).filter(({ score }) => score)
  const awards = roundAwards(snapshot, turnResultsBySeat)
  const quoteOf = ({ player }: RankedSpeaker) => turnResultsBySeat[player.seat]?.transcript.trim()

  return (
    <StageShell stageTitle={stageTitle} showBackdrop>
      <h1 className="sr-only">{t('results.heading')}</h1>
      <div className="grid w-full items-stretch gap-6 lg:grid-cols-[1.25fr_1fr] lg:gap-10">
        {champion ? (
          <ChampionCard champion={champion} quote={quoteOf(champion)} rules={snapshot.rules} />
        ) : (
          <Card variant="stage" className="flex items-center justify-center p-8 text-center">
            <p className="text-lead text-cream-dim">{t('results.emptyScores')}</p>
          </Card>
        )}
        <div className="flex min-w-0 flex-col justify-center gap-4">
          {others.length > 0 && (
            <ol className="flex flex-col gap-3" start={2}>
              {others.map((speaker, index) => (
                <RunnerUp
                  key={speaker.player.id}
                  speaker={speaker}
                  rank={index + 2}
                  quote={quoteOf(speaker)}
                />
              ))}
            </ol>
          )}
          {awards.length > 0 && <Awards awards={awards} />}
          {snapshot.mode === 'online' && <GoalReveal snapshot={snapshot} />}
          {host && <ResultsActions hasStory={snapshot.story !== undefined} host={host} />}
        </div>
      </div>
    </StageShell>
  )
}

function ChampionCard({
  champion,
  quote,
  rules,
}: {
  champion: RankedSpeaker
  quote?: string
  rules: GameRules
}) {
  const { t } = useTranslation('host')
  const reducedMotion = useReducedMotion()
  const { player, score } = champion
  const avatar = defendantAvatarUrl(player.avatarId, player.seat, 1024)
  return (
    <motion.section
      initial={reducedMotion ? false : { scale: 0.85, rotate: -3, opacity: 0 }}
      animate={{ scale: 1, rotate: 0, opacity: 1 }}
      transition={ENTRANCE}
      className="relative flex min-h-120 flex-col lg:min-h-[64dvh] justify-between gap-6 overflow-hidden rounded-lg border-4 border-ink bg-marquee p-6 text-ink shadow-offset-onair sm:p-8"
    >
      {avatar && (
        <motion.img
          src={avatar}
          alt=""
          initial={reducedMotion ? false : { x: '30%' }}
          animate={{ x: 0 }}
          transition={{ ...ENTRANCE, delay: 0.15 }}
          className="absolute -right-10 bottom-0 h-4/5 object-contain object-bottom"
        />
      )}
      <div className="relative">
        <p className="flex items-center gap-2 font-display text-lead font-extrabold">
          <Sticker id="sticker.crown" size="sm" />
          {t('results.championTag')}
        </p>
        <h2 className="font-display text-mega font-black italic">
          {score?.titles[0] ?? t('results.championTitle')}
          <span className="block text-display break-words not-italic">{player.displayName}</span>
        </h2>
      </div>
      <div className="relative flex w-3/5 flex-col gap-3">
        {quote && (
          <blockquote className="rounded-md border-3 border-ink bg-paper px-4 py-3 font-display text-lead font-bold">
            <p className="line-clamp-4">“{quote}”</p>
          </blockquote>
        )}
        <p className="self-start rounded-card bg-marquee/90 pr-3 font-display text-mega font-black tabular-nums">
          {score?.totalScore}
          <span className="block font-body text-body font-semibold">
            {score && <ScoreSplit score={score} rules={rules} />}
          </span>
          {!!score?.runoffVotes && (
            <span className="block font-body text-body font-bold">
              {t('results.wonRunoff', { votes: score.runoffVotes })}
            </span>
          )}
        </p>
      </div>
    </motion.section>
  )
}

function RunnerUp({
  speaker: { player, score },
  rank,
  quote,
}: {
  speaker: RankedSpeaker
  rank: number
  quote?: string
}) {
  const { t } = useTranslation('host')
  const reducedMotion = useReducedMotion()
  const theme = seatTheme(player.seat)
  return (
    <motion.li
      initial={reducedMotion ? false : { x: 40, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ ...ENTRANCE, delay: 0.1 * rank }}
      className={`flex items-center gap-4 rounded-card border-3 bg-ink-soft px-4 py-3 ${theme.frame}`}
    >
      <span
        role="img"
        aria-label={t('results.rankLabel', { rank })}
        className={`w-8 font-display text-display font-black ${theme.sub}`}
      >
        {rank}
      </span>
      <DefendantAvatar name={player.displayName} avatarId={player.avatarId} seat={player.seat} />
      <div className="min-w-0 flex-1">
        <h3 className="truncate font-display text-title font-extrabold text-cream">
          {player.displayName}
        </h3>
        {quote && <p className="line-clamp-2 text-body text-cream-dim">“{quote}”</p>}
      </div>
      <span className="font-display text-display font-black tabular-nums text-cream">
        {score?.totalScore}
      </span>
    </motion.li>
  )
}

function Awards({ awards }: { awards: readonly RoundAward[] }) {
  const { t } = useTranslation('host')
  return (
    <section aria-labelledby="round-awards">
      <h2 id="round-awards" className="mb-3 font-display text-lead font-bold text-marquee">
        {t('results.awardsHeading')}
      </h2>
      <ul className="grid auto-cols-fr grid-flow-col gap-3">
        {awards.map(({ kind, playerName, word }) => (
          <li
            key={kind}
            className="flex flex-col gap-1 rounded-card border-3 border-ink bg-cream p-3 text-ink shadow-offset-onair odd:-rotate-1 even:rotate-1"
          >
            <Sticker id={AWARD_STICKER[kind]} size="md" />
            <span className="font-display text-lead font-extrabold">
              {t(`results.awards.${kind}`)}
            </span>
            <span className="break-words text-body text-muted-on-cream">
              {playerName}
              {word && ` · “${word}”`}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function ResultsActions({
  hasStory,
  host: { playAgain, closeRoom },
}: {
  hasStory: boolean
  host: ResultsHost
}) {
  const { t } = useTranslation('host')
  const [busy, setBusy] = useState<'play' | 'close' | null>(null)

  async function run(kind: 'play' | 'close', action: () => Promise<void>) {
    setBusy(kind)
    try {
      await action()
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3 pt-2">
      <Button size="lg" disabled={busy !== null} onClick={() => void run('play', playAgain)}>
        {t(hasStory ? 'story.goOn' : 'results.playAgain')}
      </Button>
      <Link href="/episodes" className={buttonClass('secondary', 'lg')}>
        {t('results.changeStage')}
      </Link>
      {closeRoom && (
        <Button
          variant="ghost"
          disabled={busy !== null}
          onClick={() => void run('close', closeRoom)}
        >
          {busy === 'close' ? t('results.closing') : t('results.closeRoom')}
        </Button>
      )}
    </div>
  )
}
