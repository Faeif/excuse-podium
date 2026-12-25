import { normalizeLocale } from '@ep/i18n'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams, useSearch } from 'wouter'
import { stageSpecs, stageViewFor } from '../content.ts'
import { CommentFeed } from '../features/crowd/CommentFeed.tsx'
import { HostControlPanel } from '../features/host-panel/HostControlPanel.tsx'
import { HostLobbyView } from '../features/lobby/HostLobbyView.tsx'
import { useRoomStory } from '../features/room-story/useRoomStory.ts'
import { RoomStage } from '../features/showtime/RoomStage.tsx'
import { useDirector, useRoomShow } from '../features/showtime/useRoomShow.ts'
import {
  buildFakeRoomSnapshot,
  buildFakeTurnResult,
  FAKE_PHASE_ORDER,
  type FakeDisplayPhase,
  isFakeRoomEnabled,
} from '../lib/fakeRoom.ts'
import { useRoomStream } from '../lib/sse.ts'
import { usePreloadExpressions } from '../stage/usePreloadExpressions.ts'
import { Button } from '../ui/Button.tsx'
import { StageFrame } from '../ui/StageFrame.tsx'

export function HostRoomPage() {
  const { t, i18n } = useTranslation()
  const params = useParams<{ code: string }>()
  const search = useSearch()
  const qs = new URLSearchParams(search)
  const roomCode = (params.code ?? 'R327').toUpperCase()
  const stageId = qs.get('stage') ?? stageSpecs[0]?.id ?? 'classroom-r301'
  const fakeMode = isFakeRoomEnabled(search)
  const direction = useDirector(roomCode)

  const initialFakePhase = (qs.get('phase') as FakeDisplayPhase | null) ?? 'LOBBY'
  const [fakePhase, setFakePhase] = useState<FakeDisplayPhase>(
    FAKE_PHASE_ORDER.includes(initialFakePhase) ? initialFakePhase : 'LOBBY',
  )

  useEffect(() => {
    const requestedPhase = new URLSearchParams(search).get('phase') as FakeDisplayPhase | null
    if (requestedPhase && FAKE_PHASE_ORDER.includes(requestedPhase)) setFakePhase(requestedPhase)
  }, [search])

  const { state: liveStream } = useRoomStream({
    roomCode,
    enabled: !fakeMode,
    onEvent: direction.onEvent,
  })

  const fakeSnapshot = useMemo(() => {
    const snapshot = buildFakeRoomSnapshot(
      roomCode,
      stageId,
      fakePhase === 'RECORD' ? 'SHOWTIME' : fakePhase === 'LIVE' ? 'PREP' : fakePhase,
    )
    return fakePhase === 'SHOWTIME' ? { ...snapshot, recordingWindow: null } : snapshot
  }, [roomCode, stageId, fakePhase])

  const snapshot = fakeMode ? fakeSnapshot : liveStream.snapshot
  const activePhase: FakeDisplayPhase = fakeMode ? fakePhase : (snapshot?.phase ?? 'LOBBY')
  const tale = useRoomStory(snapshot)
  const recording = Boolean(snapshot?.recordingWindow)
  const isTelling = tale.telling !== undefined
  const stageView = stageViewFor(snapshot ?? { stageId, locale: normalizeLocale(i18n.language) })
  usePreloadExpressions(stageView?.spec)
  const activeSeat = snapshot?.activeDefendantSeat ?? null
  const turnResult = useMemo(() => {
    if (fakeMode) return buildFakeTurnResult(roomCode, stageView?.spec.id)
    if (activeSeat !== null) return liveStream.turnResultsBySeat[activeSeat]
    return liveStream.lastTurnResult
  }, [
    activeSeat,
    fakeMode,
    liveStream.lastTurnResult,
    liveStream.turnResultsBySeat,
    roomCode,
    stageView?.spec.id,
  ])

  const turnResultsBySeat =
    fakeMode && turnResult ? { [turnResult.seat]: turnResult } : liveStream.turnResultsBySeat

  const [commentsHidden, setCommentsHidden] = useState(false)

  const sendHostPhaseAction = useCallback(
    async (
      action:
        | { kind: 'advance'; targetPhase?: FakeDisplayPhase | 'TWIST' | 'CLOSED' }
        | { kind: 'pause' }
        | { kind: 'extend'; extraSeconds: number }
        | { kind: 'close'; reason?: 'host_closed' | 'finished' },
    ): Promise<boolean> => {
      if (fakeMode) {
        if (action.kind === 'advance') {
          if (
            action.targetPhase &&
            FAKE_PHASE_ORDER.includes(action.targetPhase as FakeDisplayPhase)
          ) {
            setFakePhase(action.targetPhase as FakeDisplayPhase)
          } else {
            const idx = FAKE_PHASE_ORDER.indexOf(fakePhase)
            setFakePhase(FAKE_PHASE_ORDER[(idx + 1) % FAKE_PHASE_ORDER.length] ?? 'LOBBY')
          }
        } else if (action.kind === 'close') {
          setFakePhase('LOBBY')
        }
        return true
      }
      try {
        const res = await fetch(`/api/rooms/${encodeURIComponent(roomCode)}/phase`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'content-type': 'application/json',
            'x-idempotency-key': crypto.randomUUID().replaceAll('-', ''),
          },
          body: JSON.stringify(action),
        })
        return res.ok
      } catch {
        return false
      }
    },
    [fakeMode, fakePhase, roomCode],
  )

  const sendKickPlayer = useCallback(
    async (playerId: string): Promise<boolean> => {
      if (fakeMode) return true
      try {
        const res = await fetch(`/api/rooms/${encodeURIComponent(roomCode)}/kick`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ playerId }),
        })
        return res.ok
      } catch {
        return false
      }
    },
    [fakeMode, roomCode],
  )

  const voiceUrl = useCallback(
    async (filename: string) =>
      `/api/rooms/${encodeURIComponent(roomCode)}/media/tts/${encodeURIComponent(filename)}`,
    [roomCode],
  )
  const show = useRoomShow({
    fakeMode,
    activePhase,
    isRecording: recording,
    isTelling,
    turnResult,
    cues: direction.cues,
    voiceUrl,
  })
  const skipPhase = () => void sendHostPhaseAction({ kind: 'advance' })

  return (
    <StageFrame fullBleed hideNav>
      <div className="relative flex min-h-dvh flex-1 flex-col bg-ink text-cream">
        <RoomStage
          stageId={stageId}
          stageView={stageView}
          snapshot={snapshot}
          activePhase={activePhase}
          liveStream={liveStream}
          turnResult={turnResult}
          turnResultsBySeat={turnResultsBySeat}
          direction={direction}
          show={show}
          tale={tale}
          lobby={
            <HostLobbyView
              roomCode={roomCode}
              stageTitle={stageView?.text.title ?? t('app.name')}
              snapshot={snapshot}
              fakeMode={fakeMode}
              onStartFake={() => setFakePhase('EYECATCH')}
              onOpening={tale.hasOpening ? tale.open : undefined}
            />
          }
          host={{
            skip: skipPhase,
            toResults: () => void sendHostPhaseAction({ kind: 'advance', targetPhase: 'RESULTS' }),
            playAgain: async () => {
              await sendHostPhaseAction({ kind: 'advance', targetPhase: 'LOBBY' })
            },
            closeRoom: async () => {
              await sendHostPhaseAction({ kind: 'close', reason: 'finished' })
            },
          }}
          fakeMode={fakeMode}
          onFakePhase={setFakePhase}
        />

        {!commentsHidden && <CommentFeed comments={liveStream.comments} />}

        <HostControlPanel
          roomCode={roomCode}
          snapshot={snapshot}
          fakeMode={fakeMode}
          soundOn={show.sound.isOn}
          showSoundButton={
            Boolean(snapshot) && !recording && !isTelling && activePhase !== 'CLOSED'
          }
          onToggleSound={show.sound.toggle}
          audioMuted={show.sound.isMuted}
          onUnlockAudio={show.sound.unlock}
          onToggleMute={show.sound.toggleMute}
          commentsHidden={commentsHidden}
          onToggleComments={() => setCommentsHidden((hidden) => !hidden)}
          onReplaySegment={show.replay}
          onLoadSampleClip={show.replay}
          onPhaseAction={(action) => sendHostPhaseAction(action)}
          onKickPlayer={(playerId) => sendKickPlayer(playerId)}
        />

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
