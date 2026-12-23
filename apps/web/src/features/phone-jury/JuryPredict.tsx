import type { Player, RoomSnapshot } from '@ep/contracts'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useServerCountdown } from '../../lib/useServerCountdown.ts'
import { Button } from '../../ui/Button.tsx'
import { Pill } from '../../ui/Pill.tsx'
import { ContestantButton } from './ContestantButton.tsx'

export function JuryPredict({
  snapshot,
  lockedSeat,
  clockOffsetMs = 0,
  busy = false,
  errorText = null,
  onSubmit,
}: {
  snapshot: RoomSnapshot
  lockedSeat: number | null
  clockOffsetMs?: number
  busy?: boolean
  errorText?: string | null
  onSubmit: (targetSeat: number) => void
}) {
  const { t } = useTranslation('phone')
  const countdown = useServerCountdown(snapshot.phaseEndsAt, clockOffsetMs)
  const allContestants = snapshot.players
    .filter((p) => p.role === 'defendant' || p.role === 'bot')
    .sort((a, b) => a.seat - b.seat)
  const contestants = allContestants.filter((p) => p.connected)
  const [selectedSeat, setSelectedSeat] = useState<number | null>(lockedSeat)
  const activeSeat =
    lockedSeat ?? (contestants.some((c) => c.seat === selectedSeat) ? selectedSeat : null)
  const lockedPlayer: Player | undefined =
    lockedSeat !== null ? allContestants.find((p) => p.seat === lockedSeat) : undefined

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col gap-1">
          <span className="font-display text-caption font-extrabold text-marquee">
            {t('jury.predict.eyebrow')}
          </span>
          <h1 className="font-display text-display font-black text-balance italic text-cream">
            {t('jury.predict.title')}
          </h1>
          <p className="text-small text-cream-dim">
            {t('jury.predict.subtitle', { points: snapshot.rules.points.predictCorrect })}
          </p>
        </div>
        {snapshot.phaseEndsAt !== null && <Pill tone="marquee">{countdown}s</Pill>}
      </div>

      <div className="grid grid-cols-1 gap-3">
        {(lockedSeat !== null ? allContestants : contestants).map((candidate) => {
          return (
            <ContestantButton
              key={candidate.id}
              player={candidate}
              detail={t('jury.predict.seatLabel', { seat: candidate.seat })}
              picked={activeSeat === candidate.seat}
              disabled={lockedSeat !== null || busy}
              onPick={() => setSelectedSeat(candidate.seat)}
            />
          )
        })}
      </div>

      {lockedSeat !== null ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-card border-2 border-saved bg-ink p-3 text-center"
        >
          <p className="font-display text-label font-extrabold text-saved">
            {t('jury.predict.locked', {
              name: lockedPlayer?.displayName ?? t('jury.predict.seatLabel', { seat: lockedSeat }),
            })}
          </p>
          <p className="mt-1 text-caption text-cream-dim">{t('jury.predict.waiting')}</p>
        </div>
      ) : (
        <Button
          size="lg"
          variant="primary"
          aria-busy={busy}
          disabled={activeSeat === null || busy}
          onClick={() => activeSeat !== null && onSubmit(activeSeat)}
          className="w-full"
        >
          {t('jury.predict.submit')}
        </Button>
      )}

      {errorText && (
        <p
          role="alert"
          className="rounded-md border-2 border-onair bg-ink p-2 text-center text-caption text-onair"
        >
          {errorText}
        </p>
      )}
    </div>
  )
}
