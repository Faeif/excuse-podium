import type { GameRules, RoomSnapshot, TurnResponse } from '@ep/contracts'
import { motion, useReducedMotion } from 'motion/react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import { GoalReveal } from '../apart/SecretGoals.tsx'
import { StandingBar } from '../creators/StandingBar.tsx'
import { JuryLeaderboardCard } from '../party-extras/JuryLeaderboardCard.tsx'
import { useJuryStandings } from '../party-extras/useJuryStandings.ts'
import {
  DefendantAvatar,
  defendantAvatarUrl,
  StageShell,
  seatTheme,
} from '../showtime/BroadcastChrome.tsx'
import { type RoundAward, roundAwards } from './awards.ts'
import { ChampionBackdrop } from './ChampionBackdrop.tsx'
import { ChampionConfetti } from './ChampionConfetti.tsx'
import { EndingCard } from './EndingCard.tsx'
import { type RankedSpeaker, rankSpeakers } from './rankSpeakers.ts'
import { ScoreBadge } from './ScoreBadge.tsx'
import { ScoreSplit } from './ScoreSplit.tsx'

const ENTRANCE = { type: 'spring', stiffness: 220, damping: 20 } as const
const AWARD_STICKER = {
  troublemaker: 'sticker.tornado',
  sniper: 'sticker.eye',
  daredevil: 'sticker.fire',
} as const

const UUID_SLUG = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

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
  const [showEndingCard, setShowEndingCard] = useState(false)
  const [champion, ...others] = rankSpeakers(snapshot).filter(({ score }) => score)
  const awards = roundAwards(snapshot, turnResultsBySeat)
  const standings = useJuryStandings(snapshot.code, host !== undefined)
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
          {snapshot.rules.format === 'alibi-sync' && champion && others.length > 0 && (
            <AlibiCompare
              speakers={[champion, ...others].slice(0, 4)}
              quoteOf={quoteOf}
              turnResultsBySeat={turnResultsBySeat}
            />
          )}
          {awards.length > 0 && <Awards awards={awards} />}
          <JuryLeaderboardCard standings={standings} />
          {snapshot.mode === 'online' && <GoalReveal snapshot={snapshot} />}
          {champion && (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="md" onClick={() => setShowEndingCard(true)}>
                {t('endingCard.openCta')}
              </Button>
            </div>
          )}
          {snapshot.customEpisode && UUID_SLUG.test(snapshot.stageId) && (
            <StandingBar slug={snapshot.stageId} />
          )}
          {host && <ResultsActions hasStory={snapshot.story !== undefined} host={host} />}
        </div>
      </div>
      {showEndingCard && champion && (
        <EndingCard
          snapshot={snapshot}
          stageTitle={stageTitle}
          champion={champion}
          quote={quoteOf(champion)}
          awards={awards}
          turnResultsBySeat={turnResultsBySeat}
          onClose={() => setShowEndingCard(false)}
        />
      )}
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
      className="relative flex min-h-120 flex-col justify-between gap-6 overflow-hidden rounded-lg border-4 border-ink bg-marquee p-6 text-ink shadow-offset-onair sm:p-8 lg:min-h-[64dvh]"
    >
      <ChampionBackdrop focus="right" />
      <ChampionConfetti />
      {avatar && (
        <motion.img
          src={avatar}
          alt=""
          initial={reducedMotion ? false : { x: '30%', opacity: 0 }}
          animate={reducedMotion ? { x: 0, opacity: 1 } : { x: 0, opacity: 1, y: [0, -6, 0] }}
          transition={{
            x: { ...ENTRANCE, delay: 0.15 },
            opacity: { duration: 0.3, delay: 0.15 },
            y: { duration: 3.6, repeat: Number.POSITIVE_INFINITY, ease: 'easeInOut', delay: 0.6 },
          }}
          className="absolute -right-8 bottom-0 z-10 h-[84%] object-contain object-bottom drop-shadow-lg max-sm:top-24 max-sm:bottom-auto max-sm:h-64"
        />
      )}
      <div className="relative z-20 flex flex-col items-start gap-2">
        <p className="inline-flex -rotate-2 items-center gap-2 rounded-pill border-3 border-ink bg-paper px-3.5 py-1 font-display text-small font-black text-ink shadow-offset-onair">
          <motion.span
            animate={reducedMotion ? undefined : { rotate: [-10, 10, -10], y: [0, -2, 0] }}
            transition={{ duration: 2.2, repeat: Number.POSITIVE_INFINITY, ease: 'easeInOut' }}
            className="inline-flex"
          >
            <Sticker id="sticker.crown" size="sm" />
          </motion.span>
          {t('results.championTag')}
        </p>
        <h2 className="flex flex-col items-start gap-2 font-display text-display leading-none font-black italic drop-shadow-xs sm:text-mega">
          <span>{score?.titles[0] ?? t('results.championTitle')}</span>
          <span className="inline-flex items-center gap-2 rounded-card border-3 border-ink bg-cream px-3.5 py-1 text-title break-words not-italic sm:text-display shadow-offset-onair">
            {player.displayName}
          </span>
        </h2>
      </div>
      <div className="relative z-20 flex w-full flex-col gap-3 max-sm:mt-32 sm:w-3/5">
        {quote && (
          <motion.blockquote
            initial={reducedMotion ? false : { y: 18, opacity: 0, rotate: -2 }}
            animate={{ y: 0, opacity: 1, rotate: -1 }}
            transition={{ ...ENTRANCE, delay: 0.2 }}
            className="relative rounded-md border-4 border-ink bg-paper px-4 py-3 font-display text-lead font-bold shadow-offset-onair"
          >
            <p className="line-clamp-4">“{quote}”</p>
            <span
              aria-hidden="true"
              className="absolute -right-2.5 bottom-5 size-4 rotate-45 border-r-4 border-t-4 border-ink bg-paper"
            />
          </motion.blockquote>
        )}
        <ScoreBadge
          score={score?.totalScore ?? 0}
          label={t('endingCard.scoreLabel')}
          detail={
            <>
              {score && <ScoreSplit score={score} rules={rules} />}
              {!!score?.runoffVotes && (
                <span className="mt-0.5 block font-body text-caption font-bold text-saved">
                  {t('results.wonRunoff', { votes: score.runoffVotes })}
                </span>
              )}
            </>
          }
        />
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

function AlibiCompare({
  speakers,
  quoteOf,
  turnResultsBySeat,
}: {
  speakers: readonly RankedSpeaker[]
  quoteOf: (speaker: RankedSpeaker) => string | undefined
  turnResultsBySeat: Readonly<Record<number, TurnResponse>>
}) {
  const { t } = useTranslation('host')
  return (
    <section
      aria-label={t('endingCard.alibiTitle')}
      className="flex flex-col gap-2.5 rounded-card border-3 border-logic bg-ink-soft p-4"
    >
      <div>
        <h3 className="font-display text-lead font-black text-marquee">
          {t('endingCard.alibiTitle')}
        </h3>
        <p className="text-small text-cream-dim">{t('endingCard.alibiHint')}</p>
      </div>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {speakers.map((speaker) => {
          const quote = quoteOf(speaker)
          const judgeLine = turnResultsBySeat[speaker.player.seat]?.replies[0]?.line
          return (
            <div
              key={speaker.player.id}
              className="flex flex-col gap-1.5 rounded-md border-2 border-cream/20 bg-ink p-3"
            >
              <span className="font-display text-label font-black text-cream">
                {speaker.player.displayName}
              </span>
              <p className="font-body text-small text-cream">
                {quote ? `“${quote}”` : t('endingCard.alibiSilent')}
              </p>
              {judgeLine && <p className="text-micro text-marquee">{judgeLine}</p>}
            </div>
          )
        })}
      </div>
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
