import type { RoomSnapshot, TurnResponse, TurnStamp } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import type { RoomComment } from '../../lib/sse.ts'
import { Card } from '../../ui/Card.tsx'
import { Pill, type PillTone } from '../../ui/Pill.tsx'
import { DefendantAvatar } from './BroadcastChrome.tsx'

const STAMP_TONE: Record<TurnStamp, PillTone> = {
  saved: 'saved',
  cap: 'onair',
  chaos: 'chaos',
}

/** Live mini-stage shown on player phones when a room runs in remote online mode. */
export function OnlineStageCard({
  snapshot,
  situation,
  turn,
  castNames,
  comments,
}: {
  snapshot: RoomSnapshot
  situation?: string
  turn?: TurnResponse
  castNames: Record<string, { name: string }>
  comments: readonly RoomComment[]
}) {
  const { t } = useTranslation('phone')
  const activeSeat = snapshot.activeDefendantSeat
  const speaker =
    activeSeat !== null ? snapshot.players.find((player) => player.seat === activeSeat) : undefined
  const recentComments = comments.slice(-3)

  return (
    <Card variant="stage" className="mb-3 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-display text-caption font-extrabold text-marquee">
          {t('online.stageEyebrow')}
        </span>
        {turn && (
          <div className="flex items-center gap-1.5">
            <Pill tone={STAMP_TONE[turn.stamp]}>{t(`online.stamp.${turn.stamp}`)}</Pill>
            <Pill tone="marquee">{t('online.aiScore', { score: turn.aiScore })}</Pill>
          </div>
        )}
      </div>

      {situation && (
        <p className="rounded-md border border-cream/15 bg-ink px-3 py-2 text-caption text-cream-dim">
          {situation}
        </p>
      )}

      {speaker && (
        <div className="flex items-center gap-3">
          <DefendantAvatar
            seat={speaker.seat}
            name={speaker.displayName}
            avatarId={speaker.avatarId}
            size="sm"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-lead font-black text-cream">
              {speaker.displayName}
            </p>
            {!turn && (
              <p className="text-caption text-cream-dim">
                {t(snapshot.recordingWindow ? 'online.speakingNow' : 'online.waitingVerdict')}
              </p>
            )}
          </div>
        </div>
      )}

      {turn && (
        <div className="flex flex-col gap-2.5">
          {turn.transcript.trim() && (
            <blockquote className="rounded-md border-2 border-cream/20 bg-ink px-3 py-2 text-small text-cream italic">
              “{turn.transcript}”
            </blockquote>
          )}

          {(turn.matchedMustWords.length > 0 || turn.hitBannedWords.length > 0) && (
            <div className="flex flex-wrap gap-1.5">
              {turn.matchedMustWords.map((word) => (
                <Pill key={`must-${word}`} tone="saved">
                  {t('online.mustHit', { word })}
                </Pill>
              ))}
              {turn.hitBannedWords.map((word) => (
                <Pill key={`ban-${word}`} tone="onair">
                  {t('online.bannedHit', { word })}
                </Pill>
              ))}
            </div>
          )}

          <ul className="flex flex-col gap-1.5">
            {turn.replies.map((reply) => (
              <li
                key={reply.castId}
                className="rounded-md border border-cream/15 bg-ink-soft px-3 py-2 text-caption text-cream"
              >
                <span className="mr-1.5 font-display font-extrabold text-marquee">
                  {castNames[reply.castId]?.name ?? reply.castId}:
                </span>
                <span>{reply.line}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {recentComments.length > 0 && (
        <div className="flex flex-col gap-1 border-t border-cream/15 pt-2">
          <span className="font-display text-caption font-bold text-cream-dim">
            {t('online.crowdChat')}
          </span>
          <ul className="flex flex-col gap-1">
            {recentComments.map((item) => (
              <li key={item.seq} className="truncate text-caption text-cream">
                <span className="mr-1 font-bold text-marquee">{item.displayName}:</span>
                <span>{item.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  )
}
