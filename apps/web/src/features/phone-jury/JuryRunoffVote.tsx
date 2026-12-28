import type { RoomSnapshot } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Pill } from '../../ui/Pill.tsx'
import { ContestantButton } from './ContestantButton.tsx'

export function JuryRunoffVote({
  snapshot,
  finalistSeats,
  votedSeat,
  busy = false,
  errorText = null,
  onVoteFinalist,
}: {
  snapshot: RoomSnapshot
  finalistSeats: readonly number[]
  votedSeat: number | null
  busy?: boolean
  errorText?: string | null
  onVoteFinalist: (seat: number) => void
}) {
  const { t } = useTranslation('phone')
  const contestants = snapshot.players
    .filter((p) => p.role === 'defendant' || p.role === 'bot')
    .sort((a, b) => a.seat - b.seat)
  const finalists =
    finalistSeats.length >= 2
      ? contestants.filter((p) => finalistSeats.includes(p.seat))
      : contestants.slice(0, 2)
  const votedPlayer = votedSeat !== null ? contestants.find((p) => p.seat === votedSeat) : undefined

  return (
    <div className="flex flex-col gap-5 text-center">
      <div className="flex flex-col gap-1">
        <span className="font-display text-caption font-extrabold text-onair">
          {t('jury.runoff.eyebrow')}
        </span>
        <h1 className="font-display text-display font-black text-balance italic text-cream">
          {t('jury.runoff.title')}
        </h1>
        <p className="text-small text-cream-dim">
          {t('jury.runoff.subtitle', { gap: snapshot.rules.scoring.runoffGap })}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3">
        {finalists.map((finalist) => {
          return (
            <ContestantButton
              key={finalist.id}
              player={finalist}
              label={t('jury.runoff.voteFor', { name: finalist.displayName })}
              detail={t('jury.runoff.tapToVote')}
              picked={votedSeat === finalist.seat}
              disabled={votedSeat !== null || busy}
              onPick={() => onVoteFinalist(finalist.seat)}
            />
          )
        })}
      </div>

      {votedSeat !== null && (
        <div role="status" aria-live="polite" className="flex flex-col items-center gap-1">
          <Pill tone="saved">
            {t('jury.runoff.locked', {
              name: votedPlayer?.displayName ?? t('jury.predict.seatLabel', { seat: votedSeat }),
            })}
          </Pill>
          <p className="text-caption text-cream-dim">{t('jury.runoff.waiting')}</p>
        </div>
      )}

      {errorText && (
        <p
          role="alert"
          className="rounded-md border-2 border-onair bg-ink p-2 text-caption text-onair"
        >
          {errorText}
        </p>
      )}
    </div>
  )
}
