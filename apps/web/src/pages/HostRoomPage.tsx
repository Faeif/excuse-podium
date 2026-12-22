import { hasAsset } from '@ep/assets'
import { motion as motionTokens, space } from '@ep/tokens'
import { motion, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams, useSearch } from 'wouter'
import { situationText, stages } from '../content.ts'
import { HostControlPanel } from '../features/host-panel/HostControlPanel.tsx'
import { HostLobbyView } from '../features/lobby/HostLobbyView.tsx'
import { ResultsStage } from '../features/results/ResultsStage.tsx'
import { RunoffStage } from '../features/results/RunoffStage.tsx'
import { usePreferences } from '../features/settings/preferencesStore.ts'
import { StageShell } from '../features/showtime/BroadcastChrome.tsx'
import { ChallengeStage } from '../features/showtime/Challenge.tsx'
import { Eyecatch } from '../features/showtime/Eyecatch.tsx'
import { PrepStage } from '../features/showtime/Prep.tsx'
import { RecordingStage } from '../features/showtime/RecordingStage.tsx'
import { SabotageStage } from '../features/showtime/Sabotage.tsx'
import { TwistStage } from '../features/showtime/Twist.tsx'
import { Director, type DirectorState } from '../lib/director.ts'
import {
  buildFakeRoomSnapshot,
  buildFakeTurnResult,
  FAKE_PHASE_ORDER,
  type FakeDisplayPhase,
  isFakeRoomEnabled,
} from '../lib/fakeRoom.ts'
import { useRoomStream } from '../lib/sse.ts'
import { bindHostAudioShortcuts, HostAudioMixer } from '../sfx/mixer.ts'
import { isMuted } from '../sfx/sfx.ts'
import { poleToSavedPercent, ShowtimeStage } from '../stage/ShowtimeStage.tsx'
import { Button } from '../ui/Button.tsx'
import { Card } from '../ui/Card.tsx'
import { Meter } from '../ui/Meter.tsx'
import { Pill } from '../ui/Pill.tsx'
import { StageFrame } from '../ui/StageFrame.tsx'
import { Sticker } from '../ui/Sticker.tsx'

export function HostRoomPage() {
  const { t } = useTranslation()
  const { t: tCards } = useTranslation('cards')
  const params = useParams<{ code: string }>()
  const search = useSearch()
  const qs = new URLSearchParams(search)
  const roomCode = (params.code ?? 'R327').toUpperCase()
  const stageId = qs.get('stage') ?? stages[0]?.spec.id ?? 'classroom-r301'
  const fakeMode = isFakeRoomEnabled(search)
  const reducedMotion = useReducedMotion()
  const [cues, setCues] = useState<DirectorState>({ serial: null, parallel: [] })
  const director = useMemo(() => new Director(setCues), [])
  useEffect(() => {
    director.reset(roomCode)
  }, [director, roomCode])
  const onEvent = useCallback(
    (event: Parameters<Director['accept']>[0]) => director.accept(event),
    [director],
  )
  const onSerialComplete = useCallback(() => {
    if (cues.serial) director.finishSerial(cues.serial.event.seq)
  }, [cues.serial, director])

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
    onEvent,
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
  const stageView = stages.find((s) => s.spec.id === (snapshot?.stageId ?? stageId)) ?? stages[0]
  const situation = snapshot ? situationText(snapshot) : undefined
  const activeSeat = snapshot?.activeDefendantSeat ?? null
  const turnResult = useMemo(() => {
    if (fakeMode) return buildFakeTurnResult(roomCode, stageView?.spec.id)
    if (activeSeat !== null && liveStream.turnResultsBySeat[activeSeat]) {
      return liveStream.turnResultsBySeat[activeSeat]
    }
    return liveStream.lastTurnResult
  }, [
    activeSeat,
    fakeMode,
    liveStream.lastTurnResult,
    liveStream.turnResultsBySeat,
    roomCode,
    stageView?.spec.id,
  ])

  const [mixer] = useState(() => new HostAudioMixer())
  const prefs = usePreferences()
  const [audioEnabled, setAudioEnabled] = useState(false)
  const [audioMuted, setAudioMuted] = useState(() => isMuted())

  useEffect(() => {
    mixer.setVolumes({
      voice: prefs.voiceVolume,
      sfx: prefs.sfxVolume,
      music: prefs.musicVolume,
    })
    mixer.setClarityOptions({ autoDuckOnVoice: prefs.autoDuckOnVoice })
  }, [mixer, prefs.autoDuckOnVoice, prefs.musicVolume, prefs.sfxVolume, prefs.voiceVolume])
  const [livePlaybackMs, setLivePlaybackMs] = useState(0)
  const [liveCastSpeaking, setLiveCastSpeaking] = useState(false)
  const [textModeForced, setTextModeForced] = useState(false)
  const [replayNonce, setReplayNonce] = useState(0)
  const playedTurnIdRef = useRef<string | null>(null)
  const getVoiceRmsLevel = useCallback(() => mixer.getVoiceRmsLevel(), [mixer])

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

  useEffect(() => {
    if (fakeMode || activePhase !== 'SHOWTIME' || snapshot?.recordingWindow || !turnResult) {
      setLivePlaybackMs(0)
      setLiveCastSpeaking(false)
      return
    }
    const startedAt = performance.now() + replayNonce * 0
    let rafId = 0
    const step = (now: number) => {
      setLivePlaybackMs(Math.max(0, Math.round(now - startedAt)))
      rafId = requestAnimationFrame(step)
    }
    rafId = requestAnimationFrame(step)
    return () => cancelAnimationFrame(rafId)
  }, [activePhase, fakeMode, replayNonce, snapshot?.recordingWindow, turnResult])

  useEffect(() => {
    if (
      fakeMode ||
      !audioEnabled ||
      audioMuted ||
      activePhase !== 'SHOWTIME' ||
      snapshot?.recordingWindow ||
      !turnResult?.leadTtsAudioKey
    ) {
      return
    }
    const playKey = `${turnResult.turnId}:${replayNonce}`
    if (playedTurnIdRef.current === playKey) return
    playedTurnIdRef.current = playKey
    const filename = turnResult.leadTtsAudioKey.split('/').at(-1)
    if (!filename) return
    let cancelled = false
    setLiveCastSpeaking(true)
    void mixer
      .playVoiceUrl(
        `/api/rooms/${encodeURIComponent(roomCode)}/media/tts/${encodeURIComponent(filename)}`,
      )
      .finally(() => {
        if (!cancelled) setLiveCastSpeaking(false)
      })
    return () => {
      cancelled = true
      setLiveCastSpeaking(false)
    }
  }, [
    activePhase,
    audioEnabled,
    audioMuted,
    fakeMode,
    mixer,
    roomCode,
    snapshot?.recordingWindow,
    turnResult,
    replayNonce,
  ])

  const heardSerial = useRef<number | null>(null)
  const heardParallel = useRef(new Set<number>())
  const recording = Boolean(snapshot?.recordingWindow)
  useLayoutEffect(() => {
    mixer.setPhase(recording ? 'RECORD' : activePhase === 'LIVE' ? 'SHOWTIME' : activePhase)
  }, [activePhase, mixer, recording])
  useEffect(() => {
    if (fakeMode) return
    const initialMuted = isMuted()
    mixer.setMuted(initialMuted)
    setAudioMuted(initialMuted)
    const unbind = bindHostAudioShortcuts(mixer)
    return () => {
      unbind()
      mixer.dispose()
    }
  }, [fakeMode, mixer])
  useEffect(() => {
    if (!audioEnabled || fakeMode) return
    const seq = cues.serial?.event.seq ?? null
    if (seq !== null && seq !== heardSerial.current) {
      mixer.playSfx(cues.serial?.kind === 'score' ? 'sting' : 'whoosh')
    }
    heardSerial.current = seq
    for (const cue of cues.parallel) {
      if (!heardParallel.current.has(cue.event.seq) && cue.kind === 'card') mixer.playSfx('whoosh')
    }
    heardParallel.current = new Set(cues.parallel.map((cue) => cue.event.seq))
  }, [audioEnabled, cues, fakeMode, mixer])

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
        {snapshot && !fakeMode && !recording && activePhase !== 'CLOSED' && (
          <Button
            size="sm"
            variant="secondary"
            className="absolute bottom-4 right-4 z-30"
            onClick={() => {
              if (!audioEnabled) {
                mixer.setMuted(false)
                setAudioMuted(false)
                setAudioEnabled(mixer.enablePhaseMusic())
              } else {
                setAudioMuted(mixer.toggleMute())
              }
            }}
          >
            {!audioEnabled || audioMuted ? t('preview.unmute') : t('preview.mute')}
          </Button>
        )}
        <Eyecatch
          key={fakeMode ? 'fake' : cues.serial?.event.seq}
          visible={
            fakeMode
              ? activePhase === 'EYECATCH'
              : !snapshot?.recordingWindow && cues.serial?.kind === 'phase'
          }
          stageId={stageView?.spec.id ?? stageId}
          title={stageView?.text.title ?? t('app.name')}
          subtitle={
            activePhase === 'TWIST' ? tCards('phase.TWIST') : (situation ?? stageView?.text.tagline)
          }
          onComplete={fakeMode ? () => setFakePhase('SABOTAGE') : onSerialComplete}
        />

        {!snapshot?.recordingWindow && cues.serial?.kind === 'score' && (
          <motion.div
            key={cues.serial.event.seq}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 0] }}
            transition={{ duration: Number.parseFloat(motionTokens.normal) / 1000 }}
            onAnimationComplete={onSerialComplete}
          >
            <Card variant="stage">{cues.serial.event.result.aiScore}</Card>
          </motion.div>
        )}

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 flex flex-wrap items-center justify-center gap-3 overflow-hidden"
        >
          {!snapshot?.recordingWindow &&
            cues.parallel.map((cue) => (
              <motion.div
                key={cue.event.seq}
                initial={{ opacity: 0 }}
                animate={
                  reducedMotion
                    ? { opacity: [0, 1, 0] }
                    : { opacity: [0, 1, 0], y: [space.press, 0, `-${space.press}`] }
                }
                transition={{ duration: Number.parseFloat(motionTokens.normal) / 1000 }}
                onAnimationComplete={() => director.finishParallel(cue.event.seq)}
              >
                {cue.kind === 'card' ? (
                  <Card variant="paper">{cue.event.card.word}</Card>
                ) : hasAsset(cue.event.stickerId) ? (
                  <Sticker id={cue.event.stickerId} size="lg" />
                ) : null}
              </motion.div>
            ))}
        </div>

        {activePhase === 'SHOWTIME' || (fakeMode && activePhase === 'RECORD') ? (
          <div className="flex flex-1">
            {!snapshot?.recordingWindow && turnResult && (
              <ShowtimeStage
                stageId={stageView?.spec.id}
                stageTitle={stageView?.text.title ?? t('app.name')}
                defendantName={
                  snapshot?.players.find((p) => p.seat === turnResult.seat)?.displayName ??
                  snapshot?.players[1]?.displayName ??
                  t('pages.hostRoom.defaultDefendant')
                }
                defendantSeat={turnResult.seat}
                durationSeconds={snapshot?.rules.seconds.record ?? 15}
                believabilityPole={snapshot?.believabilityPole ?? 24}
                playbackMs={fakeMode ? 4000 : livePlaybackMs}
                phase="verdict"
                tokens={[]}
                result={turnResult}
                isCastSpeaking={fakeMode ? true : liveCastSpeaking}
                getVoiceRmsLevel={fakeMode ? undefined : getVoiceRmsLevel}
                scoreChips={(snapshot?.scores ?? []).map((s, idx) => ({
                  playerId: s.playerId,
                  displayName:
                    snapshot?.players.find((p) => p.id === s.playerId)?.displayName ??
                    t('pages.hostRoom.defaultPlayer', { index: idx + 1 }),
                  totalScore: s.totalScore,
                  mysteryHidden: s.mysteryHidden,
                  active:
                    snapshot?.players.find((p) => p.id === s.playerId)?.seat === turnResult.seat,
                }))}
                reactions={liveStream.reactions}
                onNext={fakeMode ? () => setFakePhase('RESULTS') : undefined}
              />
            )}
            {!snapshot?.recordingWindow && !fakeMode && !turnResult && (
              <Card
                variant="stage"
                className="mx-auto my-auto flex w-full max-w-5xl flex-col items-center gap-3 text-center"
              >
                {snapshot && (
                  <Meter
                    className="w-full"
                    label={t('stage.showtime.poleTitle')}
                    value={poleToSavedPercent(snapshot.believabilityPole)}
                  />
                )}
                <h2 className="font-display text-title font-bold text-cream">
                  {tCards('record.awaitingResult')}
                </h2>
              </Card>
            )}
            {snapshot?.recordingWindow && (
              <RecordingStage
                snapshot={{ ...snapshot, recordingWindow: snapshot.recordingWindow }}
                stageTitle={stageView?.text.title ?? t('app.name')}
                clockOffsetMs={fakeMode ? 0 : liveStream.clockOffsetMs}
              />
            )}
          </div>
        ) : activePhase === 'LOBBY' ? (
          <HostLobbyView
            roomCode={roomCode}
            stageTitle={stageView?.text.title ?? t('app.name')}
            snapshot={snapshot}
            fakeMode={fakeMode}
            onStartFake={() => setFakePhase('EYECATCH')}
          />
        ) : snapshot && activePhase === 'SABOTAGE' ? (
          <SabotageStage
            snapshot={snapshot}
            stageTitle={stageView?.text.title ?? t('app.name')}
            clockOffsetMs={fakeMode ? 0 : liveStream.clockOffsetMs}
            onNextFake={fakeMode ? () => setFakePhase('CHALLENGE') : undefined}
          />
        ) : snapshot && activePhase === 'PREP' ? (
          <PrepStage
            snapshot={snapshot}
            stageTitle={stageView?.text.title ?? t('app.name')}
            clockOffsetMs={fakeMode ? 0 : liveStream.clockOffsetMs}
            onNextFake={fakeMode ? () => setFakePhase('TWIST') : undefined}
          />
        ) : snapshot && activePhase === 'TWIST' ? (
          <TwistStage
            snapshot={snapshot}
            stageTitle={stageView?.text.title ?? t('app.name')}
            clockOffsetMs={fakeMode ? 0 : liveStream.clockOffsetMs}
          />
        ) : snapshot && activePhase === 'CHALLENGE' ? (
          <ChallengeStage
            snapshot={snapshot}
            stageTitle={stageView?.text.title ?? t('app.name')}
            clockOffsetMs={fakeMode ? 0 : liveStream.clockOffsetMs}
            onNextFake={fakeMode ? () => setFakePhase('PREP') : undefined}
          />
        ) : snapshot && activePhase === 'RUNOFF' ? (
          <RunoffStage
            snapshot={snapshot}
            stageTitle={stageView?.text.title ?? t('app.name')}
            turnResultsBySeat={liveStream.turnResultsBySeat}
            onAdvanceToResults={() =>
              void sendHostPhaseAction({ kind: 'advance', targetPhase: 'RESULTS' })
            }
          />
        ) : snapshot && activePhase === 'RESULTS' ? (
          <ResultsStage
            snapshot={snapshot}
            stageTitle={stageView?.text.title ?? t('app.name')}
            onPlayAgain={async () => {
              await sendHostPhaseAction({ kind: 'advance', targetPhase: 'LOBBY' })
            }}
            onCloseRoom={async () => {
              await sendHostPhaseAction({ kind: 'close', reason: 'finished' })
            }}
          />
        ) : activePhase === 'EYECATCH' ? (
          <StageShell
            stageTitle={stageView?.text.title ?? t('app.name')}
            situation={situation}
            showBackdrop
          >
            <div className="mx-auto flex max-w-3xl flex-col items-center gap-3 text-center">
              <Pill tone="marquee">{stageView?.text.title ?? t('app.name')}</Pill>
              <h1 className="font-display text-display font-black italic text-cream md:text-heading">
                {stageView?.text.title ?? t('app.name')}
              </h1>
              {!situation && stageView?.text.tagline && (
                <p className="text-lead text-cream-dim">{stageView.text.tagline}</p>
              )}
            </div>
          </StageShell>
        ) : (
          <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-between gap-6 p-6">
            <header className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="font-display text-title font-black italic text-marquee">
                  {t('app.wordmark')}
                </span>
                <Pill tone="marquee">{t('pages.hostRoom.roomBadge', { code: roomCode })}</Pill>
                <Pill tone="logic">{tCards(`phase.${activePhase}`)}</Pill>
              </div>
              <Pill
                tone={fakeMode ? 'chaos' : liveStream.status === 'connected' ? 'saved' : 'onair'}
              >
                {fakeMode ? t('pages.hostRoom.previewModeBadge') : liveStream.status}
              </Pill>
            </header>

            <Card
              variant="stage"
              className="my-auto flex flex-col items-center gap-4 p-8 text-center"
            >
              <Pill tone="marquee">{stageView?.text.title}</Pill>
              <h1 className="font-display text-display font-black text-cream">
                {tCards(`phase.${activePhase}`)}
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

        <HostControlPanel
          roomCode={roomCode}
          snapshot={snapshot}
          fakeMode={fakeMode}
          audioMuted={audioMuted}
          textModeForced={textModeForced}
          onUnlockAudio={() => {
            mixer.setMuted(false)
            setAudioMuted(false)
            setAudioEnabled(mixer.enablePhaseMusic())
          }}
          onToggleMute={() => setAudioMuted(mixer.toggleMute())}
          onToggleTextMode={() => setTextModeForced((prev) => !prev)}
          onReplaySegment={() => {
            playedTurnIdRef.current = null
            setReplayNonce((n) => n + 1)
          }}
          onLoadSampleClip={() => {
            playedTurnIdRef.current = null
            setReplayNonce((n) => n + 1)
          }}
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
