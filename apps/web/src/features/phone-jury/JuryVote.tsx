import type { JurySnipeEntry, ReactionStickerId, RoomSnapshot, VoteChoice } from '@ep/contracts'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { Meter } from '../../ui/Meter.tsx'
import { Pill } from '../../ui/Pill.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import { DefendantAvatar } from '../showtime/BroadcastChrome.tsx'

const REACTION_BUTTONS: ReadonlyArray<{
  stickerId: ReactionStickerId
  labelKey: 'jury.react.cap' | 'jury.react.saved' | 'jury.react.fire' | 'jury.react.shameless'
}> = [
  { stickerId: 'sticker.cross', labelKey: 'jury.react.cap' },
  { stickerId: 'sticker.check', labelKey: 'jury.react.saved' },
  { stickerId: 'sticker.fire', labelKey: 'jury.react.fire' },
  { stickerId: 'sticker.masks', labelKey: 'jury.react.shameless' },
]

export function JuryVote({
  snapshot,
  targetSeat,
  myVote,
  tally,
  busy = false,
  errorText = null,
  reactionNote = null,
  activeSnipe = null,
  onDismissSnipe,
  onVote,
  onReactBatch,
  onSimulateSnipe,
}: {
  snapshot: RoomSnapshot
  targetSeat: number | null
  myVote: VoteChoice | null
  tally: { capCount: number; savedCount: number }
  busy?: boolean
  errorText?: string | null
  reactionNote?: string | null
  activeSnipe?: JurySnipeEntry | null
  onDismissSnipe?: () => void
  onVote: (seat: number, choice: VoteChoice) => void
  onReactBatch: (stickerId: ReactionStickerId, count: number) => void
  onSimulateSnipe?: () => void
}) {
  const { t } = useTranslation('phone')
  const [tapCount, setTapCount] = useState(0)
  const pendingRef = useRef<Partial<Record<ReactionStickerId, number>>>({})
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const defendant = snapshot.players.find((p) => p.seat === targetSeat)
  const snipedDefendant = activeSnipe
    ? snapshot.players.find((p) => p.seat === activeSnipe.targetSeat)
    : undefined
  const totalVotes = tally.capCount + tally.savedCount
  const savedPct = totalVotes > 0 ? Math.round((tally.savedCount / totalVotes) * 100) : 50

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  const flushReactions = () => {
    timerRef.current = null
    const snapshotPending = { ...pendingRef.current }
    pendingRef.current = {}
    for (const [stickerId, count] of Object.entries(snapshotPending)) {
      if (count && count > 0) {
        onReactBatch(stickerId as ReactionStickerId, Math.min(10, count))
      }
    }
  }

  const handleTapReaction = (stickerId: ReactionStickerId) => {
    setTapCount((prev) => prev + 1)
    pendingRef.current[stickerId] = (pendingRef.current[stickerId] ?? 0) + 1
    if (!timerRef.current) {
      timerRef.current = setTimeout(flushReactions, 300)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {activeSnipe && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-start justify-between gap-2 rounded-card border-3 border-ink bg-marquee p-3 text-ink shadow-offset-onair"
        >
          <div className="flex flex-col gap-0.5">
            <span className="font-display text-lead font-black">
              {t('jury.snipe.toastTitle', { points: activeSnipe.bonusPoints })}
            </span>
            <span className="text-caption font-bold">
              {t('jury.snipe.toastBody', {
                name: snipedDefendant?.displayName ?? `#${activeSnipe.targetSeat}`,
                word: activeSnipe.word,
              })}
            </span>
          </div>
          {onDismissSnipe && (
            <button
              type="button"
              onClick={onDismissSnipe}
              className="min-h-11 min-w-11 shrink-0 cursor-pointer rounded-pill border-2 border-ink bg-paper px-2 font-display text-caption font-extrabold text-ink"
            >
              {t('jury.snipe.dismiss')}
            </button>
          )}
        </div>
      )}

      <Card variant="stage" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1 text-center">
          <span className="font-display text-caption font-extrabold text-marquee">
            {t('jury.vote.eyebrow')}
          </span>
          <h1 className="font-display text-title font-black text-cream">{t('jury.vote.title')}</h1>
        </div>

        {defendant ? (
          <div className="flex items-center justify-center gap-3 rounded-card border-2 border-cream/20 bg-ink p-3">
            <DefendantAvatar
              seat={defendant.seat}
              name={defendant.displayName}
              avatarId={defendant.avatarId}
              size="sm"
            />
            <span className="font-display text-lead font-black text-cream">
              {t('jury.vote.defendantLabel', { name: defendant.displayName })}
            </span>
          </div>
        ) : (
          <p className="text-center text-small text-cream-dim">{t('jury.vote.waiting')}</p>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Button
            variant="danger"
            size="lg"
            disabled={!defendant || myVote !== null || busy}
            onClick={() => defendant && onVote(defendant.seat, 'cap')}
            className="min-h-20 flex-col gap-0.5 rounded-card py-4"
          >
            <span className="font-display text-title font-black">{t('jury.vote.cap')}</span>
            <span className="text-caption font-bold">{t('jury.vote.capSub')}</span>
          </Button>
          <Button
            variant="saved"
            size="lg"
            disabled={!defendant || myVote !== null || busy}
            onClick={() => defendant && onVote(defendant.seat, 'saved')}
            className="min-h-20 flex-col gap-0.5 rounded-card py-4"
          >
            <span className="font-display text-title font-black">{t('jury.vote.saved')}</span>
            <span className="text-caption font-bold">{t('jury.vote.savedSub')}</span>
          </Button>
        </div>

        {myVote && (
          <div className="flex justify-center">
            <Pill tone={myVote === 'saved' ? 'saved' : 'onair'}>
              {myVote === 'saved' ? t('jury.vote.votedSaved') : t('jury.vote.votedCap')}
            </Pill>
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <Meter
            label={t('jury.vote.tally', { cap: tally.capCount, saved: tally.savedCount })}
            value={savedPct}
            max={100}
            tone={savedPct >= 50 ? 'saved' : 'onair'}
            showValue={false}
          />
        </div>

        {errorText && (
          <p
            role="alert"
            className="rounded-md border-2 border-onair bg-ink p-2 text-center text-caption text-onair"
          >
            {errorText}
          </p>
        )}
      </Card>

      <Card variant="surface" className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <span className="font-display text-caption font-extrabold text-cream">
            {t('jury.react.title')}
          </span>
          {tapCount > 0 && (
            <span className="text-caption font-bold text-marquee">
              {t('jury.react.sentCount', { count: tapCount })}
            </span>
          )}
        </div>
        <div className="grid grid-cols-4 gap-2">
          {REACTION_BUTTONS.map((btn) => (
            <button
              key={btn.stickerId}
              type="button"
              onClick={() => handleTapReaction(btn.stickerId)}
              className="flex min-h-14 cursor-pointer flex-col items-center justify-center gap-1 rounded-card border-2 border-cream/25 bg-ink px-1 py-2 text-cream transition-[transform,border-color] duration-fast ease-pop hover:border-marquee active:scale-95"
            >
              <Sticker id={btn.stickerId} size="sm" />
              <span className="font-display text-caption font-extrabold leading-none">
                {t(btn.labelKey)}
              </span>
            </button>
          ))}
        </div>
        {reactionNote && (
          <p role="status" className="text-center text-caption text-marquee">
            {reactionNote}
          </p>
        )}
        {onSimulateSnipe && (
          <Button size="sm" variant="ghost" onClick={onSimulateSnipe}>
            {t('jury.preview.simulateSnipe', { points: snapshot.rules.points.snipeBonus })}
          </Button>
        )}
      </Card>
    </div>
  )
}
