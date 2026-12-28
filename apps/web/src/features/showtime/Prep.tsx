import type { Player, RoomSnapshot } from '@ep/contracts'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { situationText } from '../../content.ts'
import { useServerCountdown } from '../../lib/useServerCountdown.ts'
import { Button } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { Meter } from '../../ui/Meter.tsx'
import { Pill } from '../../ui/Pill.tsx'
import { Sticker } from '../../ui/Sticker.tsx'
import { askForMicrophone } from '../../voice/mediaSupport.ts'
import { CountdownBox, DefendantAvatar, StageShell, seatTheme } from './BroadcastChrome.tsx'
import { SpeakerBrief } from './SpeakerBrief.tsx'

export function PrepStage({
  snapshot,
  stageTitle,
  clockOffsetMs,
  onNextFake,
}: {
  snapshot: RoomSnapshot
  stageTitle?: string
  clockOffsetMs: number
  onNextFake?: () => void
}) {
  const { t } = useTranslation('cards')
  const countdown = useServerCountdown(snapshot.phaseEndsAt, clockOffsetMs)
  const stageSeats = snapshot.players
    .filter((player) => (player.role === 'defendant' || player.role === 'bot') && player.connected)
    .sort((a, b) => a.seat - b.seat)
  const humanDefendants = stageSeats.filter((player) => player.role === 'defendant')
  const readyCount = humanDefendants.filter((player) =>
    snapshot.readyPlayerIds.includes(player.id),
  ).length
  const gridCols = stageSeats.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'

  return (
    <StageShell
      stageTitle={stageTitle}
      situation={situationText(snapshot)}
      footer={
        <>
          <Card
            variant="paper"
            className="flex items-center gap-3 rounded-pill border-3 border-ink bg-cream px-5 py-2 text-ink shadow-offset-marquee"
          >
            <Sticker id="sticker.hourglass" size="sm" />
            <span className="font-display text-small font-bold">{t('prep.footerHint')}</span>
          </Card>
          {onNextFake && (
            <Button variant="primary" size="md" onClick={onNextFake}>
              {t('prep.nextStep')}
            </Button>
          )}
        </>
      }
    >
      <section aria-label={t('prep.title')} className="flex w-full flex-col gap-5">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <p className="font-display text-label font-bold text-marquee">{t('prep.eyebrow')}</p>
            <h1 className="font-display text-display leading-none font-black italic text-cream md:text-heading">
              {t('prep.title')}
            </h1>
            <p className="text-body text-cream-dim">{t('prep.headline')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Pill tone="saved" className="px-4 py-1.5 text-label">
              {t('prep.readyCount', { ready: readyCount, total: humanDefendants.length })}
            </Pill>
            {countdown !== null && (
              <CountdownBox
                seconds={countdown}
                srLabel={t('prep.seconds', { seconds: countdown })}
              />
            )}
          </div>
        </header>

        <Card variant="stage" className="p-4">
          <Meter
            label={t('prep.readySkipHint')}
            value={readyCount}
            max={humanDefendants.length || 1}
            tone="saved"
          />
        </Card>

        <div className={`grid grid-cols-1 gap-5 ${gridCols}`}>
          {stageSeats.map((player) => {
            const theme = seatTheme(player.seat)
            const isBot = player.role === 'bot'
            const isReady = isBot || snapshot.readyPlayerIds.includes(player.id)
            return (
              <Card
                key={player.id}
                variant="stage"
                className={`flex flex-col items-center gap-4 rounded-card border-2 bg-ink-soft/80 p-6 text-center shadow-none ${theme.frame}`}
              >
                <DefendantAvatar
                  name={player.displayName}
                  avatarId={player.avatarId}
                  seat={player.seat}
                  size="lg"
                />
                <div className="flex flex-col gap-0.5">
                  <h2 className="font-display text-title font-black text-cream">
                    {player.displayName}
                  </h2>
                  <p className={`font-display text-small font-bold ${theme.sub}`}>
                    {t('prep.seatLabel', { seat: String(player.seat).padStart(2, '0') })}
                  </p>
                </div>
                <Pill tone={isReady ? 'saved' : 'ink'} className="px-4 py-1.5 text-label">
                  {isReady ? `✓ ${t('prep.ready')}` : t('prep.notReady')}
                </Pill>
              </Card>
            )
          })}
        </div>
      </section>
    </StageShell>
  )
}

export function PrepPhone({
  roomCode,
  snapshot,
  player,
  playerToken,
  clockOffsetMs,
  fakeMode,
}: {
  roomCode: string
  snapshot: RoomSnapshot
  player: Player
  playerToken: string | null
  clockOffsetMs: number
  fakeMode: boolean
}) {
  const { t } = useTranslation('cards')
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  const [fakeReady, setFakeReady] = useState(false)
  const countdown = useServerCountdown(snapshot.phaseEndsAt, clockOffsetMs)
  const ready = fakeReady || snapshot.readyPlayerIds.includes(player.id)
  const defendants = snapshot.players.filter(
    (candidate) => candidate.role === 'defendant' && candidate.connected,
  )
  const total = defendants.length
  const readyCount = defendants.filter(
    (candidate) =>
      snapshot.readyPlayerIds.includes(candidate.id) || (fakeReady && candidate.id === player.id),
  ).length

  const markReady = async () => {
    if (ready || pending || (!playerToken && !fakeMode)) return
    setPending(true)
    setFailed(false)
    if (fakeMode) {
      setFakeReady(true)
      setPending(false)
      return
    }
    await askForMicrophone()
    try {
      const response = await fetch(`/api/rooms/${roomCode}/ready`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${playerToken}`,
          'x-idempotency-key': crypto.randomUUID().replaceAll('-', ''),
        },
        signal: AbortSignal.timeout(5000),
      })
      if (!response.ok) setFailed(true)
    } catch {
      setFailed(true)
    } finally {
      setPending(false)
    }
  }

  return (
    <Card
      variant="stage"
      className={`flex flex-col items-center gap-4 border-2 p-6 text-center ${seatTheme(player.seat).frame}`}
    >
      <DefendantAvatar
        name={player.displayName}
        avatarId={player.avatarId}
        seat={player.seat}
        size="lg"
      />
      <div className="flex flex-col gap-1">
        <p className="font-display text-caption font-bold text-marquee">
          {t('prep.seatLabel', { seat: String(player.seat).padStart(2, '0') })}
        </p>
        <h1 className="font-display text-heading leading-none font-black italic text-cream">
          {t('prep.title')}
        </h1>
      </div>
      {countdown !== null && (
        <Pill tone="logic" className="px-4 py-1 text-label">
          {t('prep.seconds', { seconds: countdown })}
        </Pill>
      )}
      <SpeakerBrief snapshot={snapshot} seat={player.seat} />
      <Meter
        className="w-full"
        label={t('prep.readyCount', { ready: readyCount, total })}
        value={readyCount}
        max={total || 1}
        tone="saved"
        showValue={false}
      />
      {failed && (
        <p role="alert" className="text-small text-onair">
          {t('prep.error')}
        </p>
      )}
      <Button
        variant="saved"
        size="lg"
        className="w-full"
        disabled={ready || pending}
        onClick={() => void markReady()}
      >
        {ready ? t('prep.waiting') : t('prep.ready')}
      </Button>
    </Card>
  )
}
