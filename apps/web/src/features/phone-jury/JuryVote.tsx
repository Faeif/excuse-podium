import {
  type JurySnipeEntry,
  MAX_REACTION_COUNT,
  REACTION_STICKER_CONFIG,
  REACTION_STICKER_IDS,
  type ReactionStickerId,
  type RoomSnapshot,
  type VoteChoice,
} from '@ep/contracts'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import rules from '../../../../../packages/scenarios/rules.json' with { type: 'json' }
import { Button } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { Meter } from '../../ui/Meter.tsx'
import { Pill } from '../../ui/Pill.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import { DefendantAvatar } from '../showtime/BroadcastChrome.tsx'

export function JuryVote({
  snapshot,
  targetSeat,
  myVote,
  tally,
  busy = false,
  cooldownMs = (snapshot.rules.limits.reaction ?? rules.limits.reaction).cooldownMs,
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
  cooldownMs?: number
  errorText?: string | null
  reactionNote?: string | null
  activeSnipe?: JurySnipeEntry | null
  onDismissSnipe?: () => void
  onVote: (seat: number, choice: VoteChoice) => void
  onReactBatch: (stickerId: ReactionStickerId, count: number) => Promise<number>
  onSimulateSnipe?: () => void
}) {
  const { t } = useTranslation('phone')
  const { batchMs } = snapshot.rules.limits.reaction ?? rules.limits.reaction
  const [tapCount, setTapCount] = useState(0)
  const pendingRef = useRef<Partial<Record<ReactionStickerId, number>>>({})
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const cooldownUntilRef = useRef(0)
  const onReactBatchRef = useRef(onReactBatch)
  onReactBatchRef.current = onReactBatch
  const mountedRef = useRef(true)

  const defendant =
    targetSeat !== null ? snapshot.players.find((p) => p.seat === targetSeat) : undefined
  const snipedDefendant = activeSnipe
    ? snapshot.players.find((p) => p.seat === activeSnipe.targetSeat)
    : undefined
  const totalVotes = tally.capCount + tally.savedCount
  const savedPct = totalVotes > 0 ? Math.round((tally.savedCount / totalVotes) * 100) : 50
  const meterTone = totalVotes === 0 ? 'marquee' : savedPct >= 50 ? 'saved' : 'onair'

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  const scheduleFlush = (delayMs: number) => {
    if (timerRef.current) return
    timerRef.current = setTimeout(() => {
      timerRef.current = null
      const entries = Object.entries(pendingRef.current).filter(
        (entry): entry is [ReactionStickerId, number] => (entry[1] ?? 0) > 0,
      )
      const first = entries[0]
      if (!first) return
      const [firstSticker, firstCount] = first
      delete pendingRef.current[firstSticker]
      cooldownUntilRef.current = Date.now() + cooldownMs
      void onReactBatchRef
        .current(firstSticker, Math.min(MAX_REACTION_COUNT, firstCount))
        .then((accepted) => {
          if (mountedRef.current && accepted > 0) {
            setTapCount((prev) => prev + accepted)
          }
        })
      if (entries.length > 1) {
        scheduleFlush(Math.max(batchMs, cooldownMs))
      }
    }, delayMs)
  }

  const handleTapReaction = (stickerId: ReactionStickerId) => {
    if (!defendant) return
    pendingRef.current[stickerId] = (pendingRef.current[stickerId] ?? 0) + 1
    const remainingCooldown = Math.max(0, cooldownUntilRef.current - Date.now())
    scheduleFlush(Math.max(batchMs, remainingCooldown))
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
            <Button
              variant="secondary"
              size="sm"
              onClick={onDismissSnipe}
              className="min-w-11 shrink-0"
            >
              {t('jury.snipe.dismiss')}
            </Button>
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
          <p className="text-center text-small text-cream-dim">
            {t(snapshot.recordingWindow ? 'jury.vote.listening' : 'jury.vote.waiting')}
          </p>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Button
            variant="danger"
            size="tile"
            aria-busy={busy}
            disabled={!defendant || myVote !== null || busy}
            onClick={() => defendant && onVote(defendant.seat, 'cap')}
            className="min-h-20 flex-col gap-0.5"
          >
            <span className="font-display text-title font-black">{t('jury.vote.cap')}</span>
            <span className="text-caption font-bold">{t('jury.vote.capSub')}</span>
          </Button>
          <Button
            variant="saved"
            size="tile"
            aria-busy={busy}
            disabled={!defendant || myVote !== null || busy}
            onClick={() => defendant && onVote(defendant.seat, 'saved')}
            className="min-h-20 flex-col gap-0.5"
          >
            <span className="font-display text-title font-black">{t('jury.vote.saved')}</span>
            <span className="text-caption font-bold">{t('jury.vote.savedSub')}</span>
          </Button>
        </div>

        {myVote && (
          <div role="status" aria-live="polite" className="flex justify-center">
            <Pill tone={myVote === 'saved' ? 'saved' : 'onair'}>
              {myVote === 'saved' ? t('jury.vote.votedSaved') : t('jury.vote.votedCap')}
            </Pill>
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <Meter
            label={t('jury.vote.tally', { cap: tally.capCount, saved: tally.savedCount })}
            value={savedPct}
            tone={meterTone}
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
            <span role="status" aria-live="polite" className="text-caption font-bold text-marquee">
              {t('jury.react.sentCount', { count: tapCount })}
            </span>
          )}
        </div>
        <div className="grid grid-cols-4 gap-2">
          {REACTION_STICKER_IDS.map((stickerId) => (
            <Button
              key={stickerId}
              variant="secondary"
              size="tile"
              disabled={!defendant}
              onClick={() => handleTapReaction(stickerId)}
              className="min-w-0 flex-col"
            >
              <Sticker id={stickerId} size="sm" />
              <span className="font-display text-caption font-extrabold leading-none">
                {t(`jury.react.${REACTION_STICKER_CONFIG[stickerId].key}`)}
              </span>
            </Button>
          ))}
        </div>
        {reactionNote && (
          <p role="status" aria-live="polite" className="text-center text-caption text-marquee">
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
