import type { RoomSnapshot } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { situationText, twistText } from '../../content.ts'
import { useServerCountdown } from '../../lib/useServerCountdown.ts'
import { Card } from '../../ui/Card.tsx'
import { Pill } from '../../ui/Pill.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import {
  CountdownBox,
  DefendantAvatar,
  SabotagePlayingCard,
  StageShell,
  seatTheme,
} from './BroadcastChrome.tsx'

import { SpotlightSpeaker } from './SpotlightSpeaker.tsx'
import { speakingOrder } from './speakingOrder.ts'

type CaptureSnapshot = RoomSnapshot & {
  recordingWindow: NonNullable<RoomSnapshot['recordingWindow']>
}

export function RecordingStage({
  snapshot,
  stageTitle,
  clockOffsetMs,
}: {
  snapshot: CaptureSnapshot
  stageTitle?: string
  clockOffsetMs: number
}) {
  const { t } = useTranslation('cards')
  const capturing = snapshot.recordingWindow.stage === 'capturing'
  const seconds = useServerCountdown(
    capturing ? snapshot.recordingWindow.captureEndsAt : snapshot.phaseEndsAt,
    clockOffsetMs,
  )
  const order = speakingOrder(snapshot)
  const doneCount = snapshot.recordingSeats.filter((s) => s.status !== 'recording').length
  const totalCount = snapshot.recordingSeats.length
  const gridCols = totalCount === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'

  return (
    <StageShell
      stageTitle={stageTitle}
      situation={situationText(snapshot)}
      twist={twistText(snapshot)}
      footer={
        !order && (
          <Card
            variant="paper"
            className="flex w-full flex-wrap items-center justify-between gap-4 rounded-card border-3 border-ink bg-cream px-6 py-3 text-ink shadow-stage"
          >
            <div className="flex items-center gap-3">
              <Sticker id="sticker.fire" size="md" />
              <div>
                <p className="font-display text-lead font-black text-ink">
                  {t('record.footerTipTitle')}
                </p>
                <p className="font-body text-small text-muted-on-cream">
                  {t('record.footerTipBody')}
                </p>
              </div>
            </div>
            <Pill tone="ink" className="px-4 py-1.5 text-label">
              {t('record.submittedCount', { done: doneCount, total: totalCount })}
            </Pill>
          </Card>
        )
      }
    >
      <section className="flex w-full flex-col gap-5">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            {!order && (
              <p className="font-display text-label font-bold text-marquee">
                {t('record.eyebrow')}
              </p>
            )}
            <h2 className="font-display text-display leading-none font-black italic text-cream md:text-heading">
              {!capturing
                ? t('record.finalizing')
                : order
                  ? t('record.speakingNow', { name: order.current.displayName })
                  : t('record.title')}
            </h2>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2.5">
            <Pill tone="onair" className="px-4 py-1.5 text-small">
              <Sticker id="sticker.micoff" size="xs" />
              <span>{t('record.quietBadge')}</span>
            </Pill>
            {seconds !== null && (
              <CountdownBox seconds={seconds} srLabel={t('prep.seconds', { seconds })} />
            )}
          </div>
        </header>

        {order ? (
          <SpotlightSpeaker snapshot={snapshot} order={order} />
        ) : (
          <div className={`grid grid-cols-1 gap-5 ${gridCols}`}>
            {snapshot.recordingSeats.map((seat) => (
              <RecordingSeatCard key={seat.seat} snapshot={snapshot} seat={seat} />
            ))}
          </div>
        )}
      </section>
    </StageShell>
  )
}

function RecordingSeatCard({
  snapshot,
  seat,
}: {
  snapshot: CaptureSnapshot
  seat: RoomSnapshot['recordingSeats'][number]
}) {
  const { t } = useTranslation('cards')
  const theme = seatTheme(seat.seat)
  const player = snapshot.players.find(
    (p) => p.seat === seat.seat && (p.role === 'defendant' || p.role === 'bot'),
  )
  const cards = snapshot.sabotageCards.filter((card) => card.targetSeat === seat.seat)
  const limit = snapshot.rules.limits.sabotagePerDefendant
  const mustPts = snapshot.rules.points.mustSay
  const bannedPts = snapshot.rules.points.banned
  const getPlayerName = (id: string) => snapshot.players.find((p) => p.id === id)?.displayName ?? ''
  const bars = seat.levels?.map((level, slot) => ({ level, id: `${seat.seat}-bar-${slot}` })) ?? []
  const status = {
    recording: 'record.statusRecording',
    uploaded: 'record.statusUploaded',
    typed: 'record.statusTyped',
    failed: 'record.statusFailed',
  } as const
  const pillTone =
    seat.status === 'failed' ? 'onair' : seat.status === 'recording' ? 'onair' : 'saved'

  return (
    <Card
      variant="stage"
      className={`flex flex-col justify-between gap-4 rounded-card border-2 bg-ink-soft/75 p-5 shadow-none ${theme.frame}`}
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3.5">
          <DefendantAvatar
            name={player?.displayName ?? String(seat.seat)}
            avatarId={player?.avatarId}
            seat={seat.seat}
            size="md"
          />
          <div className="min-w-0 flex-1">
            <h3 className="truncate font-display text-title leading-tight font-black text-cream">
              {player?.displayName}
            </h3>
            <p className={`font-display text-small font-bold ${theme.sub}`}>
              {t('record.seatLabel', {
                seat: String(seat.seat).padStart(2, '0'),
                count: cards.length,
                limit,
              })}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3.5">
          {Array.from({ length: limit }, (_, slotNumber) => ({
            slotKey: `${seat.seat}-rec-slot-${slotNumber + 1}`,
            card: cards[slotNumber] ?? null,
            tilt: slotNumber % 2 === 0 ? ('left' as const) : ('right' as const),
          })).map(({ slotKey, card, tilt }) =>
            card ? (
              <SabotagePlayingCard
                key={card.id}
                card={card}
                points={card.kind === 'must' ? mustPts : bannedPts}
                thrownBy={getPlayerName(card.thrownByPlayerId)}
                tilt={tilt}
              />
            ) : (
              <div
                key={slotKey}
                className="flex min-h-44 items-center justify-center rounded-card border-2 border-dashed border-cream/30 bg-ink/50 px-3 text-center font-display text-small font-bold text-cream-dim"
              >
                {t('sabotage.emptySlot')}
              </div>
            ),
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
        {seat.status === 'recording' && snapshot.recordingWindow.stage === 'capturing' && (
          <div className="flex flex-col items-center gap-1">
            <span className="sr-only">{t('record.waveform')}</span>
            {bars.length > 0 ? (
              <div
                role="img"
                aria-label={t('record.waveform')}
                className="flex h-9 w-24 items-center gap-1.5"
              >
                {bars.map(({ level, id }) => (
                  <span
                    key={id}
                    className="min-h-1 flex-1 rounded-pill bg-onair transition-[height] duration-fast motion-reduce:transition-none"
                    style={{ height: `${Math.max(22, level)}%` }}
                  />
                ))}
              </div>
            ) : (
              <div aria-hidden="true" className="flex h-9 items-center gap-1.5">
                {(['a', 'b', 'c', 'd', 'e'] as const).map((k) => (
                  <span key={k} className="h-4 w-1.5 animate-pulse rounded-pill bg-onair/80" />
                ))}
              </div>
            )}
          </div>
        )}
        <Pill tone={pillTone} className="px-4 py-1.5 text-label">
          {seat.status === 'recording' && <span aria-hidden="true">●</span>}
          <span>
            {t('record.seatStatus', { seat: seat.seat })}: {t(status[seat.status])}
          </span>
        </Pill>
      </div>
    </Card>
  )
}
