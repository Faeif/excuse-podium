import { normalizeLocale } from '@ep/i18n'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams, useSearch } from 'wouter'
import { stageSpecs, stageViewFor } from '../content.ts'
import { CommentFeed } from '../features/crowd/CommentFeed.tsx'
import { HostControlPanel } from '../features/host-panel/HostControlPanel.tsx'
import { HostLobbyView } from '../features/lobby/HostLobbyView.tsx'
import { useRoomStory } from '../features/room-story/useRoomStory.ts'
import { PhaseSwitcher } from '../features/showtime/PhaseSwitcher.tsx'
import { RoomStage } from '../features/showtime/RoomStage.tsx'
import { useDirector, useRoomShow } from '../features/showtime/useRoomShow.ts'
import {
  buildFakeRoomSnapshot,
  buildFakeTurnResults,
  FAKE_PHASE_ORDER,
  type FakeDisplayPhase,
  isFakeRoomEnabled,
} from '../lib/fakeRoom.ts'
import { useRoomStream } from '../lib/sse.ts'
import { usePreloadExpressions } from '../stage/usePreloadExpressions.ts'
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
  const [fakeTurnIdx, setFakeTurnIdx] = useState(0)

  const handleSetFakePhase = useCallback((phase: FakeDisplayPhase) => {
    setFakePhase(phase)
    setFakeTurnIdx(0)
  }, [])

  useEffect(() => {
    const requestedPhase = new URLSearchParams(search).get('phase') as FakeDisplayPhase | null
    if (requestedPhase && FAKE_PHASE_ORDER.includes(requestedPhase)) {
      setFakePhase(requestedPhase)
      setFakeTurnIdx(0)
    }
  }, [search])

  const { state: liveStream } = useRoomStream({
    roomCode,
    enabled: !fakeMode,
    onEvent: direction.onEvent,
  })

  const uiLocale = normalizeLocale(i18n.language)

  const fakeSnapshot = useMemo(() => {
    const base = buildFakeRoomSnapshot(
      roomCode,
      stageId,
      fakePhase === 'RECORD' ? 'SHOWTIME' : fakePhase === 'LIVE' ? 'PREP' : fakePhase,
    )
    const localized = { ...base, locale: uiLocale }
    return fakePhase === 'SHOWTIME' ? { ...localized, recordingWindow: null } : localized
  }, [roomCode, stageId, fakePhase, uiLocale])

  const snapshot = fakeMode ? fakeSnapshot : liveStream.snapshot
  const displaySnapshot = useMemo(
    () => (snapshot ? { ...snapshot, locale: uiLocale } : null),
    [snapshot, uiLocale],
  )
  const activePhase: FakeDisplayPhase = fakeMode ? fakePhase : (snapshot?.phase ?? 'LOBBY')
  const tale = useRoomStory(displaySnapshot)
  const recording = Boolean(snapshot?.recordingWindow)
  const isTelling = tale.telling !== undefined
  const stageView = stageViewFor(displaySnapshot ?? { stageId, locale: uiLocale })
  usePreloadExpressions(stageView?.spec)
  const activeSeat = snapshot?.activeDefendantSeat ?? null
  const fakeTurns = useMemo(
    () => (fakeMode ? buildFakeTurnResults(roomCode, stageView?.spec.id) : []),
    [fakeMode, roomCode, stageView?.spec.id],
  )
  const turnResult = useMemo(() => {
    if (fakeMode) return fakeTurns[fakeTurnIdx] ?? fakeTurns[0]
    if (activeSeat !== null) return liveStream.turnResultsBySeat[activeSeat]
    return liveStream.lastTurnResult
  }, [
    activeSeat,
    fakeMode,
    fakeTurnIdx,
    fakeTurns,
    liveStream.lastTurnResult,
    liveStream.turnResultsBySeat,
  ])

  const turnResultsBySeat = useMemo(() => {
    if (!fakeMode) return liveStream.turnResultsBySeat
    return Object.fromEntries(fakeTurns.map((turn) => [turn.seat, turn]))
  }, [fakeMode, fakeTurns, liveStream.turnResultsBySeat])

  const handleFakeNextTurn = useCallback(() => {
    if (fakeTurnIdx + 1 < fakeTurns.length) {
      setFakeTurnIdx((idx) => idx + 1)
      return
    }
    handleSetFakePhase('RESULTS')
  }, [fakeTurnIdx, fakeTurns.length, handleSetFakePhase])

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
          snapshot={displaySnapshot}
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
          onFakePhase={handleSetFakePhase}
          onFakeNext={handleFakeNextTurn}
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
          <PhaseSwitcher
            label={t('pages.hostRoom.phaseSwitcherAria')}
            phase={fakePhase}
            onPick={handleSetFakePhase}
          />
        )}
      </div>
    </StageFrame>
  )
}
