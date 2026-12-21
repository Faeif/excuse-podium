import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams, useSearch } from 'wouter'
import { stages } from '../content.ts'
import { HostLobbyView } from '../features/lobby/HostLobbyView.tsx'
import {
  buildFakeRoomSnapshot,
  buildFakeTurnResult,
  FAKE_PHASE_ORDER,
  type FakeDisplayPhase,
  isFakeRoomEnabled,
} from '../lib/fakeRoom.ts'
import { useRoomStream } from '../lib/sse.ts'
import { PackTransition } from '../stage/PackTransition.tsx'
import { ShowtimeStage } from '../stage/ShowtimeStage.tsx'
import { Button, Card, Pill, StageFrame } from '../ui/index.ts'

export function HostRoomPage() {
  const { t } = useTranslation()
  const params = useParams<{ code: string }>()
  const search = useSearch()
  const qs = new URLSearchParams(search)
  const roomCode = (params.code ?? 'R327').toUpperCase()
  const stageId = qs.get('stage') ?? stages[0]?.spec.id ?? 'classroom-r301'
  const fakeMode = isFakeRoomEnabled(search)

  const initialFakePhase = (qs.get('phase') as FakeDisplayPhase | null) ?? 'LOBBY'
  const [fakePhase, setFakePhase] = useState<FakeDisplayPhase>(
    FAKE_PHASE_ORDER.includes(initialFakePhase) ? initialFakePhase : 'LOBBY',
  )

  const { state: liveStream } = useRoomStream({
    roomCode,
    enabled: !fakeMode,
  })

  const fakeSnapshot = useMemo(
    () =>
      buildFakeRoomSnapshot(
        roomCode,
        stageId,
        fakePhase === 'RECORD' || fakePhase === 'LIVE' ? 'PREP' : fakePhase,
      ),
    [roomCode, stageId, fakePhase],
  )

  const snapshot = fakeMode ? fakeSnapshot : liveStream.snapshot
  const activePhase: FakeDisplayPhase = fakeMode ? fakePhase : (snapshot?.phase ?? 'LOBBY')
  const stageView = stages.find((s) => s.spec.id === (snapshot?.stageId ?? stageId)) ?? stages[0]
  const turnResult = useMemo(
    () => liveStream.lastTurnResult ?? buildFakeTurnResult(roomCode, stageView?.spec.id),
    [liveStream.lastTurnResult, roomCode, stageView?.spec.id],
  )

  const phaseDesc =
    activePhase === 'LOBBY'
      ? t('pages.hostRoom.phaseLobbyDesc')
      : activePhase === 'SABOTAGE'
        ? t('pages.hostRoom.phaseSabotageDesc')
        : activePhase === 'PREP'
          ? t('pages.hostRoom.phasePrepDesc')
          : activePhase === 'RECORD'
            ? t('pages.hostRoom.phaseRecordDesc')
            : activePhase === 'LIVE'
              ? t('pages.hostRoom.phaseLiveDesc')
              : activePhase === 'RUNOFF'
                ? t('pages.hostRoom.phaseRunoffDesc')
                : activePhase === 'RESULTS'
                  ? t('pages.hostRoom.phaseResultsDesc')
                  : null

  return (
    <StageFrame fullBleed hideNav>
      <div className="relative flex min-h-dvh flex-1 flex-col bg-ink text-cream">
        <PackTransition
          visible={activePhase === 'EYECATCH'}
          stageId={stageView?.spec.id ?? stageId}
          title={stageView?.text.title ?? t('app.name')}
          subtitle={stageView?.text.tagline}
          onComplete={fakeMode ? () => setFakePhase('SABOTAGE') : undefined}
        />

        {activePhase === 'SHOWTIME' ? (
          <div className="flex flex-1">
            <ShowtimeStage
              stageId={stageView?.spec.id}
              stageTitle={stageView?.text.title ?? t('app.name')}
              defendantName={
                snapshot?.players[1]?.displayName ?? t('pages.hostRoom.defaultDefendant')
              }
              defendantSeat={snapshot?.activeDefendantSeat ?? 1}
              durationSeconds={14.2}
              believabilityPole={snapshot?.believabilityPole ?? 24}
              playbackMs={4000}
              phase="verdict"
              tokens={[]}
              result={turnResult}
              isCastSpeaking
              scoreChips={(snapshot?.scores ?? []).map((s, idx) => ({
                playerId: s.playerId,
                displayName:
                  snapshot?.players.find((p) => p.id === s.playerId)?.displayName ??
                  t('pages.hostRoom.defaultPlayer', { index: idx + 1 }),
                totalScore: s.totalScore,
                mysteryHidden: s.mysteryHidden,
                active: idx === 0,
              }))}
              reactions={liveStream.reactions}
              onNext={fakeMode ? () => setFakePhase('RESULTS') : undefined}
            />
          </div>
        ) : activePhase === 'LOBBY' ? (
          <HostLobbyView
            roomCode={roomCode}
            stageTitle={stageView?.text.title ?? t('app.name')}
            snapshot={snapshot}
            fakeMode={fakeMode}
            onStartFake={() => setFakePhase('EYECATCH')}
          />
        ) : (
          <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-between gap-6 p-6">
            <header className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="font-display text-title font-black italic text-marquee">
                  {t('app.wordmark')}
                </span>
                <Pill tone="marquee">{t('pages.hostRoom.roomBadge', { code: roomCode })}</Pill>
                <Pill tone="logic">{activePhase}</Pill>
              </div>
              <Pill
                tone={fakeMode ? 'chaos' : liveStream.status === 'connected' ? 'saved' : 'onair'}
              >
                {fakeMode ? t('pages.hostRoom.previewModeBadge') : liveStream.status}
              </Pill>
            </header>

            {/* Teammate phase slots: [GP-04] SABOTAGE/PREP/CHALLENGE, [OPS-03] RUNOFF/RESULTS */}
            <Card
              variant="stage"
              className="my-auto flex flex-col items-center gap-4 p-8 text-center"
            >
              <Pill tone="marquee">{stageView?.text.title}</Pill>
              <h1 className="font-display text-display font-black text-cream">
                {t('pages.hostRoom.phaseHeading', { phase: activePhase })}
              </h1>
              {phaseDesc && <p className="max-w-xl text-lead text-cream-dim">{phaseDesc}</p>}
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                {(snapshot?.players ?? []).map((p) => (
                  <Pill key={p.id} tone={p.role === 'defendant' ? 'saved' : 'ink'}>
                    {p.displayName} ({p.role})
                  </Pill>
                ))}
              </div>
            </Card>
          </div>
        )}

        {/* Dev-only ?fake=1 Phase Switcher Bar for instant UI preview & E2E */}
        {fakeMode && (
          <nav
            aria-label={t('pages.hostRoom.phaseSwitcherAria')}
            className="sticky bottom-0 z-40 flex flex-wrap items-center justify-center gap-1.5 border-t-2 border-marquee bg-ink/95 px-3 py-2"
          >
            {FAKE_PHASE_ORDER.map((ph) => (
              <Button
                key={ph}
                size="sm"
                variant={fakePhase === ph ? 'primary' : 'secondary'}
                onClick={() => setFakePhase(ph)}
              >
                {ph}
              </Button>
            ))}
          </nav>
        )}
      </div>
    </StageFrame>
  )
}
