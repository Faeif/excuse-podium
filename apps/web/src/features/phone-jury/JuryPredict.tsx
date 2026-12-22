import type { Player, RoomSnapshot } from '@ep/contracts'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useServerCountdown } from '../../lib/useServerCountdown.ts'
import { Button } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { Pill } from '../../ui/Pill.tsx'
import { DefendantAvatar, seatTheme } from '../showtime/BroadcastChrome.tsx'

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
  const [selectedSeat, setSelectedSeat] = useState<number | null>(
    lockedSeat ?? contestants[0]?.seat ?? null,
  )
  const activeSeat =
    lockedSeat ??
    (contestants.some((c) => c.seat === selectedSeat)
      ? selectedSeat
      : (contestants[0]?.seat ?? null))
  const lockedPlayer: Player | undefined =
    lockedSeat !== null ? allContestants.find((p) => p.seat === lockedSeat) : undefined

  return (
    <Card variant="stage" className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col gap-1">
          <span className="font-display text-caption font-extrabold text-marquee">
            {t('jury.predict.eyebrow')}
          </span>
          <h1 className="font-display text-title font-black text-cream">
            {t('jury.predict.title')}
          </h1>
          <p className="text-small text-cream-dim">
            {t('jury.predict.subtitle', { points: snapshot.rules.points.predictCorrect })}
          </p>
        </div>
        {snapshot.phaseEndsAt !== null && <Pill tone="marquee">{countdown}s</Pill>}
      </div>

      <div className="grid grid-cols-1 gap-2.5">
        {(lockedSeat !== null ? allContestants : contestants).map((candidate) => {
          const isSelected = activeSeat === candidate.seat
          const theme = seatTheme(candidate.seat)
          return (
            <button
              key={candidate.id}
              type="button"
              disabled={lockedSeat !== null || busy}
              aria-pressed={isSelected}
              onClick={() => setSelectedSeat(candidate.seat)}
              className={`flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-card border-3 p-3 text-left transition-[transform,border-color,background-color] duration-fast ease-pop focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-marquee disabled:cursor-default motion-reduce:transition-none ${
                isSelected
                  ? 'border-marquee bg-paper text-ink shadow-offset-onair'
                  : 'border-cream/25 bg-ink text-cream hover:border-marquee/60'
              }`}
            >
              <DefendantAvatar
                seat={candidate.seat}
                name={candidate.displayName}
                avatarId={candidate.avatarId}
                size="sm"
              />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-display text-lead font-black">
                  {candidate.displayName}
                </span>
                <span
                  className={`text-caption font-bold ${isSelected ? 'text-ink/70' : theme.sub}`}
                >
                  {t('jury.predict.seatLabel', { seat: candidate.seat })}
                </span>
              </div>
              {isSelected && (
                <Pill tone="marquee">
                  <span aria-hidden="true">✓</span>
                </Pill>
              )}
            </button>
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
    </Card>
  )
}
