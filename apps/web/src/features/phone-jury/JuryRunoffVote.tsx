import type { RoomSnapshot } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { Pill } from '../../ui/Pill.tsx'
import { DefendantAvatar } from '../showtime/BroadcastChrome.tsx'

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
    .filter((p) => (p.role === 'defendant' || p.role === 'bot') && p.connected)
    .sort((a, b) => a.seat - b.seat)
  const finalists =
    finalistSeats.length >= 2
      ? contestants.filter((p) => finalistSeats.includes(p.seat))
      : contestants.slice(0, 2)
  const votedPlayer = finalists.find((p) => p.seat === votedSeat)

  return (
    <Card variant="stage" className="flex flex-col gap-4 text-center">
      <div className="flex flex-col gap-1">
        <span className="font-display text-caption font-extrabold text-onair">
          {t('jury.runoff.eyebrow')}
        </span>
        <h1 className="font-display text-title font-black text-cream">{t('jury.runoff.title')}</h1>
        <p className="text-small text-cream-dim">
          {t('jury.runoff.subtitle', { gap: snapshot.rules.scoring.runoffGap })}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3">
        {finalists.map((finalist) => {
          const isPicked = votedSeat === finalist.seat
          return (
            <div
              key={finalist.id}
              className={`flex items-center gap-3 rounded-card border-3 p-3 ${
                isPicked ? 'border-marquee bg-paper text-ink' : 'border-cream/25 bg-ink text-cream'
              }`}
            >
              <DefendantAvatar
                seat={finalist.seat}
                name={finalist.displayName}
                avatarId={finalist.avatarId}
                size="sm"
              />
              <span className="min-w-0 flex-1 truncate text-left font-display text-lead font-black">
                {finalist.displayName}
              </span>
              <Button
                size="md"
                variant={isPicked ? 'saved' : 'primary'}
                disabled={votedSeat !== null || busy}
                onClick={() => onVoteFinalist(finalist.seat)}
              >
                {t('jury.runoff.voteFor', { name: finalist.displayName })}
              </Button>
            </div>
          )
        })}
      </div>

      {votedPlayer && (
        <div className="flex flex-col items-center gap-1">
          <Pill tone="saved">{t('jury.runoff.locked', { name: votedPlayer.displayName })}</Pill>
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
    </Card>
  )
}
