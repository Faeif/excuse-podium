import {
  JUDGE_TASTES,
  type JudgeTaste,
  type Player,
  type RoomSnapshot,
  type TurnResponse,
} from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { PhonePoster } from '../../ui/PhonePoster.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import { DefendantAvatar } from '../showtime/BroadcastChrome.tsx'
import { rankSpeakers } from './rankSpeakers.ts'
import { ScoreSplit } from './ScoreSplit.tsx'

function TurnHighlights({ turn, taste }: { turn: TurnResponse; taste?: JudgeTaste }) {
  const { t } = useTranslation('host')
  const facts = [
    { label: t('results.mustHit'), value: turn.matchedMustWords.length, tone: 'text-saved' },
    { label: t('results.bannedHit'), value: turn.hitBannedWords.length, tone: 'text-onair' },
    ...(turn.challengeBonus === null
      ? []
      : [
          {
            label: t('results.challengeBonus'),
            value: `+${turn.challengeBonus}`,
            tone: 'text-marquee',
          },
        ]),
  ]
  const { marks } = turn
  return (
    <>
      <dl className="grid auto-cols-fr grid-flow-col gap-2">
        {facts.map(({ label, value, tone }) => (
          <div
            key={label}
            className="flex flex-col-reverse rounded-card border-2 border-cream/15 bg-ink-soft px-2 py-3 text-center"
          >
            <dt className="text-caption text-cream-dim">{label}</dt>
            <dd className={`font-display text-title font-black tabular-nums ${tone}`}>{value}</dd>
          </div>
        ))}
      </dl>
      {marks && taste && (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-label">
          {JUDGE_TASTES.filter((name) => taste[name] > 0).map((name) => (
            <div key={name} className="flex justify-between border-b-2 border-cream/10 py-1">
              <dt className="text-cream-dim">{t(`results.marks.${name}`)}</dt>
              <dd className="font-display font-black tabular-nums">{marks[name].toFixed(1)}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  )
}

export function SpeakerResult({
  snapshot,
  player,
  turn,
  isWaiting = true,
}: {
  snapshot: RoomSnapshot
  player: Player
  /** False for whoever can start the next round themselves. */
  isWaiting?: boolean
  turn?: TurnResponse
}) {
  const { t } = useTranslation('host')
  const ranked = rankSpeakers(snapshot)
  const place = ranked.findIndex((entry) => entry.player.id === player.id)
  const score = ranked[place]?.score
  const won = place === 0 && score !== undefined
  const title = won
    ? t('results.championTag')
    : t(score ? 'results.rankLabel' : 'results.notScored', { rank: place + 1 })
  return (
    <div className="flex flex-col gap-4">
      <PhonePoster
        tone={won ? 'win' : 'drama'}
        title={title}
        art={
          <div className="relative">
            <DefendantAvatar
              name={player.displayName}
              avatarId={player.avatarId}
              seat={player.seat}
              size="xl"
            />
            {won && (
              <Sticker id="sticker.crown" size="lg" className="absolute -top-6 left-1/2 -ml-7" />
            )}
          </div>
        }
      >
        {score && (
          <>
            <p className="font-display text-hero leading-none font-black tabular-nums">
              {t('results.scorePoints', { score: score.totalScore })}
            </p>
            <p className="text-label font-bold">
              <ScoreSplit score={score} rules={snapshot.rules} />
            </p>
          </>
        )}
        {turn?.transcript && (
          <p className="line-clamp-3 text-body text-balance italic">“{turn.transcript}”</p>
        )}
      </PhonePoster>
      {turn && <TurnHighlights turn={turn} taste={snapshot.rules.scoring.judges?.taste} />}
      {isWaiting && (
        <p className="text-center text-body text-cream-dim">{t('results.waitForHost')}</p>
      )}
    </div>
  )
}
