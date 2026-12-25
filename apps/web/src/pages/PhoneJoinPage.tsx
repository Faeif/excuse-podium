import { type AssetId, assetUrl, hasAsset } from '@ep/assets'
import { JoinRoomResponse, type Player } from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams, useSearch } from 'wouter'
import { gameDecks, situationText, stageSpecs, stageViewFor, twistText } from '../content.ts'
import { ApartFrame } from '../features/apart/ApartFrame.tsx'
import { ApartLobby } from '../features/apart/ApartLobby.tsx'
import { leave } from '../features/apart/roomActions.ts'
import { GoalCard } from '../features/apart/SecretGoals.tsx'
import { useApartRoom } from '../features/apart/useApartRoom.ts'
import { CommentBar } from '../features/crowd/CommentBar.tsx'
import { CommentFeed } from '../features/crowd/CommentFeed.tsx'
import { getRoomTokenStorageKey, PhoneJoinView } from '../features/phone-join/PhoneJoinView.tsx'
import { useRecordingUpload } from '../features/phone-join/useRecordingUpload.ts'
import { JuryPhaseRouter, JuryReconnectBanner } from '../features/phone-jury/JuryPhaseRouter.tsx'
import { JuryRoomClosed } from '../features/phone-jury/JuryRoomClosed.tsx'
import { SpeakerResult } from '../features/results/SpeakerResult.tsx'
import { SituationCard, StageShell } from '../features/showtime/BroadcastChrome.tsx'
import { ChallengePhone } from '../features/showtime/Challenge.tsx'
import { PrepPhone } from '../features/showtime/Prep.tsx'
import { RoomStage } from '../features/showtime/RoomStage.tsx'
import { canThrowSabotage, SabotagePhone } from '../features/showtime/Sabotage.tsx'
import { speakingOrder } from '../features/showtime/speakingOrder.ts'
import { TwistCard } from '../features/showtime/Twist.tsx'
import { useDirector } from '../features/showtime/useRoomShow.ts'
import { WaitingTurn } from '../features/showtime/WaitingTurn.tsx'
import {
  buildFakeLiveDemoPayload,
  buildFakeRoomSnapshot,
  FAKE_PHASE_ORDER,
  type FakeDisplayPhase,
  isFakeRoomEnabled,
} from '../lib/fakeRoom.ts'
import { useRoomStream } from '../lib/sse.ts'
import { readSavedPlayerName } from '../lib/storyFormat.ts'
import { detectInAppBrowser, getInAppBrowserBannerText } from '../lib/ua.ts'
import { Button } from '../ui/Button.tsx'
import { Card } from '../ui/Card.tsx'
import { PhonePoster } from '../ui/PhonePoster.tsx'
import { PhoneShell } from '../ui/PhoneShell.tsx'
import { Pill } from '../ui/Pill.tsx'
import { Sticker } from '../ui/Sticker.tsx'
import { DefendantRecorder } from '../voice/DefendantRecorder.tsx'
import { type LiveTalkBilling, LiveTalkStage } from '../voice/LiveTalkStage.tsx'
import { readSttToken } from '../voice/sonioxClient.ts'
import { MAX_WHISPERS_PER_SCENE, useLiveTalkSession } from '../voice/useLiveTalkSession.ts'

const PHASE_STICKER: Partial<Record<FakeDisplayPhase, AssetId>> = {
  EYECATCH: 'sticker.clapper',
  SABOTAGE: 'sticker.tornado',
  CHALLENGE: 'sticker.dice',
  RUNOFF: 'sticker.flag',
}

// SHOWTIME is absent: the recorder already shows the prompt next to the mic.
function phaseHintKey(phase: FakeDisplayPhase) {
  switch (phase) {
    case 'EYECATCH':
      return 'pages.phoneJoin.phaseEyecatchDesc'
    case 'SABOTAGE':
      return 'pages.phoneJoin.phaseSabotageDesc'
    case 'CHALLENGE':
      return 'pages.phoneJoin.phaseChallengeDesc'
    case 'SHOWTIME':
      return 'pages.phoneJoin.phaseShowtimeDesc'
    case 'RUNOFF':
      return 'pages.phoneJoin.phaseRunoffDesc'
    default:
      return 'pages.phoneJoin.phaseSyncingDesc'
  }
}

/** While a goal still matters and is not yet given away. */
const GOAL_PHASES: ReadonlySet<FakeDisplayPhase> = new Set([
  'SABOTAGE',
  'CHALLENGE',
  'PREP',
  'TWIST',
  'SHOWTIME',
  'RUNOFF',
])

const SITUATION_PHASES: ReadonlySet<FakeDisplayPhase> = new Set([
  'EYECATCH',
  'SABOTAGE',
  'CHALLENGE',
  'PREP',
  'TWIST',
])

export function PhoneJoinPage() {
  const { t, i18n } = useTranslation()
  const { t: tCards } = useTranslation('cards')
  const params = useParams<{ code: string }>()
  const search = useSearch()
  const qs = new URLSearchParams(search)
  const roomCode = (params.code ?? 'R327').toUpperCase()
  const stageId = qs.get('stage') ?? stageSpecs[0]?.id ?? 'classroom-r301'
  const fakeMode = isFakeRoomEnabled(search)

  const initialFakePhase = (qs.get('phase') as FakeDisplayPhase | null) ?? 'RECORD'
  const [fakePhase, setFakePhase] = useState<FakeDisplayPhase>(
    FAKE_PHASE_ORDER.includes(initialFakePhase) ? initialFakePhase : 'RECORD',
  )

  useEffect(() => {
    const requestedPhase = new URLSearchParams(search).get('phase') as FakeDisplayPhase | null
    if (requestedPhase && FAKE_PHASE_ORDER.includes(requestedPhase)) setFakePhase(requestedPhase)
  }, [search])
  const [joinedPlayer, setJoinedPlayer] = useState<Player | null>(null)
  const [reconnecting, setReconnecting] = useState(false)
  const [reconnectError, setReconnectError] = useState<string | null>(null)
  const [savedPlayerName] = useState(readSavedPlayerName)

  const queryToken = qs.get('token')
  const tokenStorageKey = getRoomTokenStorageKey(roomCode)
  const [playerToken, setPlayerToken] = useState<string | null>(() => {
    if (queryToken) return queryToken
    if (typeof window === 'undefined') return null
    try {
      return window.sessionStorage.getItem(tokenStorageKey)
    } catch {
      return null
    }
  })

  const { uploadRecording, lastSubmitText, setLastSubmitText } = useRecordingUpload(
    roomCode,
    playerToken,
  )

  useEffect(() => {
    if (!queryToken || typeof window === 'undefined') return
    try {
      window.sessionStorage.setItem(tokenStorageKey, queryToken)
    } catch {
      // Ignore private-mode storage restrictions
    }
  }, [queryToken, tokenStorageKey])

  const requestedPhase = qs.get('phase')
  const directLiveMode = !fakeMode && requestedPhase === 'LIVE' && Boolean(playerToken)

  const direction = useDirector(roomCode)
  const isApartRef = useRef(false)
  const [sentAwayId, setSentAwayId] = useState<string | null>(null)
  const onEvent = useCallback(
    (event: Parameters<typeof direction.onEvent>[0]) => {
      if (event.type === 'player.left' && event.reason === 'kicked') setSentAwayId(event.playerId)
      // With a big screen in the room, nothing here would ever play these moments.
      if (isApartRef.current) direction.onEvent(event)
    },
    [direction.onEvent],
  )
  const { state: liveStream } = useRoomStream({
    roomCode,
    token: playerToken,
    enabled: !fakeMode && !directLiveMode && Boolean(playerToken),
    onEvent,
  })

  const seatInRoom = liveStream.snapshot?.players.find((player) => player.id === joinedPlayer?.id)
  const seatChanged =
    seatInRoom !== undefined &&
    (seatInRoom.seat !== joinedPlayer?.seat || seatInRoom.role !== joinedPlayer.role)

  useEffect(() => {
    // The token names a seat, so a new seat needs a new token.
    if (fakeMode || directLiveMode || !playerToken || (joinedPlayer && !seatChanged)) return
    const controller = new AbortController()
    setReconnecting(true)
    setReconnectError(null)
    void fetch(`/api/rooms/${roomCode}/join`, {
      method: 'POST',
      headers: { authorization: `Bearer ${playerToken}` },
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
    })
      .then(async (response) => {
        if (controller.signal.aborted) return
        if (!response.ok) {
          if (response.status === 401 || response.status === 403 || response.status === 404) {
            try {
              window.sessionStorage.removeItem(tokenStorageKey)
            } catch {
              // Ignore storage restrictions
            }
            setPlayerToken(null)
          }
          const body = (await response.json().catch(() => ({}))) as { error?: string }
          setReconnectError(body.error ?? 'INVALID_ROOM_TOKEN')
          return
        }
        const result = JoinRoomResponse.parse(await response.json())
        if (controller.signal.aborted) return
        try {
          window.sessionStorage.setItem(tokenStorageKey, result.playerToken)
        } catch {
          // Ignore storage restrictions
        }
        setPlayerToken(result.playerToken)
        setJoinedPlayer(result.player)
      })
      .catch(() => {
        if (!controller.signal.aborted) setReconnectError('UNKNOWN')
      })
      .finally(() => {
        if (!controller.signal.aborted) setReconnecting(false)
      })
    return () => controller.abort()
  }, [directLiveMode, fakeMode, joinedPlayer, playerToken, roomCode, seatChanged, tokenStorageKey])

  const requestSttConfig = useCallback(async () => {
    if (!playerToken) return null
    try {
      const response = await fetch(`/api/rooms/${roomCode}/stt-token`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${playerToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          stageId,
          languageHints: i18n.language.startsWith('th') ? ['th', 'en'] : ['en', 'th'],
        }),
        signal: AbortSignal.timeout(3000),
      })
      if (!response.ok) return null
      return readSttToken(await response.json())
    } catch {
      return null
    }
  }, [i18n.language, playerToken, roomCode, stageId])

  const handleJoined = useCallback((result: { player: Player; playerToken: string }) => {
    setReconnectError(null)
    setPlayerToken(result.playerToken)
    setJoinedPlayer(result.player)
  }, [])

  const forgetSeat = useCallback(() => {
    try {
      window.sessionStorage.removeItem(tokenStorageKey)
    } catch {
      // Ignore storage restrictions
    }
    setPlayerToken(null)
    setJoinedPlayer(null)
  }, [tokenStorageKey])

  const handleLeave = useCallback(() => {
    if (playerToken) void leave(roomCode, playerToken)
    forgetSeat()
  }, [playerToken, roomCode, forgetSeat])

  useEffect(() => {
    if (!sentAwayId || sentAwayId !== joinedPlayer?.id) return
    forgetSeat()
    setReconnectError('ROOM_KICKED')
  }, [sentAwayId, joinedPlayer?.id, forgetSeat])

  const apart = useApartRoom({
    roomCode,
    playerToken,
    me: joinedPlayer,
    liveStream,
    direction,
  })
  const { isApart } = apart
  useEffect(() => {
    isApartRef.current = isApart
  }, [isApart])

  const snapshot = useMemo(
    () =>
      fakeMode
        ? buildFakeRoomSnapshot(
            roomCode,
            stageId,
            fakePhase === 'RECORD' || fakePhase === 'LIVE' ? 'PREP' : fakePhase,
          )
        : playerToken
          ? liveStream.snapshot
          : null,
    [fakeMode, roomCode, stageId, fakePhase, liveStream.snapshot, playerToken],
  )

  const phonePlayer = fakeMode
    ? snapshot?.players.find(
        (player) =>
          player.role === (qs.get('role') === 'jury' ? 'jury' : 'defendant') &&
          player.seat === Number(qs.get('seat') ?? (qs.get('role') === 'jury' ? 4 : 1)),
      )
    : joinedPlayer

  const displayPhonePlayer =
    fakeMode && phonePlayer?.role === 'jury' ? { ...phonePlayer, id: 'jury-preview' } : phonePlayer
  const recordingWindow = snapshot?.recordingWindow
  const selectedChallenge = gameDecks[snapshot?.locale ?? 'th'].challenges.find(
    (item) =>
      item.id ===
      snapshot?.challengeSelections.find((selection) => selection.seat === phonePlayer?.seat)
        ?.challengeId,
  )
  const recordSecondsRemaining = snapshot?.recordingWindow?.captureEndsAt
    ? Math.max(
        1,
        Math.ceil(
          (snapshot.recordingWindow.captureEndsAt - Date.now() - liveStream.clockOffsetMs) / 1000,
        ),
      )
    : snapshot?.rules.seconds.record

  const activePhase: FakeDisplayPhase = fakeMode
    ? fakePhase
    : (snapshot?.phase ?? (directLiveMode ? 'LIVE' : 'LOBBY'))
  const stageView = stageViewFor(snapshot ?? { stageId, locale: normalizeLocale(i18n.language) })
  const situation = snapshot ? situationText(snapshot) : undefined
  const twist = snapshot ? twistText(snapshot) : undefined
  const order = snapshot ? speakingOrder(snapshot) : null
  const bgId = stageView?.spec.backdrop as AssetId | undefined
  const bgUrl = bgId && hasAsset(bgId) ? assetUrl(bgId, 768) : null
  const demoPayload = useMemo(
    () => buildFakeLiveDemoPayload(stageView?.spec.id ?? stageId),
    [stageView?.spec.id, stageId],
  )

  const uaBanner = useMemo(() => {
    if (typeof navigator === 'undefined') return null
    return getInAppBrowserBannerText(detectInAppBrowser(navigator.userAgent))
  }, [])

  const leadCastId = stageView?.spec.cast[0]?.id ?? 'lead'
  const liveSession = useLiveTalkSession({
    enabled: !fakeMode && activePhase === 'LIVE' && Boolean(playerToken),
    roomCode,
    playerToken,
    displayName:
      snapshot?.players[1]?.displayName ?? (savedPlayerName || demoPayload.recorderDefendantName),
    sceneId: stageView?.spec.id ?? stageId,
    leadCharacterId: leadCastId,
    initialThreads: demoPayload.dmThreads,
    initialLine: demoPayload.characterLine,
    defaultCurrency: i18n.language.startsWith('th') ? 'thb' : 'usd',
  })
  const billing: LiveTalkBilling = {
    ...liveSession,
    wallet: fakeMode ? demoPayload.wallet : liveSession.wallet,
    claimDailyCheckin: () => void liveSession.claimDailyCheckin(),
    startCheckout: (packId, currency) => void liveSession.startCheckout(packId, currency),
    onRequestVoiceNote: (msg, targetCharacterId) =>
      void liveSession.requestVoiceNote(msg.id, targetCharacterId, msg.text),
  }

  // Full-bleed Live Talk + In-Game Secret Phone DM
  if (activePhase === 'LIVE') {
    const lead = stageView?.spec.cast[0]
    const leadAsset = lead ? (`${lead.asset}.neutral` as AssetId) : null

    return (
      <div className="relative flex min-h-dvh flex-col">
        <LiveTalkStage
          sceneTitle={demoPayload.sceneTitle}
          beatLabel={demoPayload.beatLabel}
          backgroundUrl={bgUrl}
          characterName={demoPayload.leadCharacterName}
          characterPortraitUrl={leadAsset && hasAsset(leadAsset) ? assetUrl(leadAsset, 768) : null}
          characterLine={fakeMode ? demoPayload.characterLine : liveSession.characterLine}
          playerName={savedPlayerName || null}
          liveTranscript={fakeMode ? '' : liveSession.liveTranscript}
          isConnected={fakeMode ? true : liveSession.isConnected}
          isAiSpeaking={fakeMode ? false : liveSession.isAiSpeaking}
          isUserSpeaking={fakeMode ? false : liveSession.isUserSpeaking}
          canSpeak={fakeMode ? true : liveSession.canSpeak}
          meters={demoPayload.meters}
          choices={demoPayload.choices}
          whispersRemaining={fakeMode ? MAX_WHISPERS_PER_SCENE : liveSession.whispersRemaining}
          maxWhispers={MAX_WHISPERS_PER_SCENE}
          suspicionRisk={fakeMode ? 12 : liveSession.suspicionRisk}
          jealousyAlert={fakeMode ? null : liveSession.jealousyAlert}
          dmThreads={fakeMode ? demoPayload.dmThreads : liveSession.dmThreads}
          isSendingDm={fakeMode ? false : liveSession.isSendingDm}
          onToggleTalk={liveSession.toggleTalk}
          onBargeIn={liveSession.bargeIn}
          onSendTypedTurn={liveSession.sendTypedTurn}
          onPickChoice={liveSession.pickChoice}
          onSendDm={(payload) => {
            void liveSession.sendDm(payload)
          }}
          onPlayVoiceNote={liveSession.playVoiceNote}
          billing={billing}
        />

        {fakeMode && (
          <nav
            aria-label={t('pages.phoneJoin.phaseSwitcherAria')}
            className="sticky bottom-0 z-40 flex flex-wrap items-center justify-center gap-1.5 border-t-2 border-marquee bg-ink/95 px-3 py-2"
          >
            {(['LOBBY', 'SABOTAGE', 'RECORD', 'LIVE', 'SHOWTIME'] as const).map((ph) => (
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
    )
  }

  const darkSolidPhase =
    activePhase === 'LOBBY' ||
    activePhase === 'SABOTAGE' ||
    activePhase === 'PREP' ||
    activePhase === 'CHALLENGE' ||
    activePhase === 'RUNOFF' ||
    activePhase === 'RESULTS' ||
    activePhase === 'CLOSED'

  const showJuryFlow =
    Boolean(snapshot) &&
    displayPhonePlayer?.role === 'jury' &&
    (activePhase === 'PREP' ||
      activePhase === 'SHOWTIME' ||
      activePhase === 'RUNOFF' ||
      activePhase === 'RESULTS' ||
      activePhase === 'CLOSED')

  const isOnStage =
    phonePlayer?.role === 'defendant' &&
    (activePhase === 'PREP' ||
      activePhase === 'CHALLENGE' ||
      snapshot?.recordingSeats.some(
        ({ seat, status }) => seat === phonePlayer.seat && status === 'recording',
      ))
  const canComment = Boolean(phonePlayer) && !isOnStage && activePhase !== 'CLOSED'

  const showReconnectBanner = activePhase !== 'LOBBY'
  const streamReconnecting = !fakeMode && liveStream.status === 'reconnecting'
  const streamError = !fakeMode && liveStream.status === 'closed' ? liveStream.error : null
  const bannerReconnecting = showReconnectBanner && (reconnecting || streamReconnecting)
  const bannerError = showReconnectBanner ? (reconnectError ?? streamError) : null

  const isWatching = isApart && !apart.isActing
  const controls = (
    <PhoneShell
      isBelowStage={isWatching}
      backgroundUrl={darkSolidPhase || isApart ? null : bgUrl}
      topBanner={
        uaBanner || bannerReconnecting || bannerError ? (
          <div className="flex flex-col gap-2">
            {uaBanner && (
              <div className="rounded-md border-2 border-ink bg-marquee px-3 py-2 font-display text-caption font-bold text-ink">
                {uaBanner}
              </div>
            )}
            <JuryReconnectBanner reconnecting={bannerReconnecting} errorText={bannerError} />
          </div>
        ) : null
      }
    >
      {activePhase !== 'LOBBY' && !isWatching && (
        <header className="flex items-center justify-between gap-2">
          <Pill tone="marquee">{t('pages.phoneJoin.roomBadge', { code: roomCode })}</Pill>
          <Pill tone="logic">{tCards(`phase.${activePhase}`)}</Pill>
        </header>
      )}

      {situation && !isWatching && SITUATION_PHASES.has(activePhase) && (
        <SituationCard text={situation} compact />
      )}

      {isApart && snapshot && joinedPlayer && GOAL_PHASES.has(activePhase) && (
        <GoalCard key={snapshot.situationId} snapshot={snapshot} playerId={joinedPlayer.id} />
      )}

      <div className={isWatching ? 'py-2' : 'my-auto py-4'}>
        {isApart && snapshot && joinedPlayer && activePhase === 'LOBBY' ? (
          <ApartLobby
            snapshot={snapshot}
            player={joinedPlayer}
            playerToken={playerToken}
            isHost={apart.isHost}
            stageTitle={stageView?.text.title ?? t('app.name')}
            onLeave={handleLeave}
            onOpening={apart.tale.hasOpening ? apart.tale.open : undefined}
          />
        ) : isWatching && !showJuryFlow && activePhase !== 'RESULTS' ? null : activePhase ===
          'RECORD' ? (
          <DefendantRecorder
            displayName={demoPayload.recorderDefendantName}
            seat={1}
            situation={situation ?? stageView?.text.tagline}
            mustWords={demoPayload.recorderMustWords}
            bannedWords={demoPayload.recorderBannedWords}
            readyCount={1}
            totalDefendants={1}
            onSubmit={(sub) =>
              setLastSubmitText(sub.transcript || t('pages.phoneJoin.voiceSubmittedFallback'))
            }
          />
        ) : !fakeMode &&
          snapshot &&
          phonePlayer?.role === 'defendant' &&
          recordingWindow &&
          snapshot.recordingSeats.some(
            (item) => item.seat === phonePlayer.seat && item.status === 'recording',
          ) &&
          activePhase === 'SHOWTIME' ? (
          <div className="flex flex-col gap-3">
            <DefendantRecorder
              displayName={phonePlayer.displayName}
              seat={phonePlayer.seat}
              situation={situation ?? stageView?.text.tagline}
              twist={twist}
              challenge={
                selectedChallenge
                  ? {
                      title: selectedChallenge.title,
                      rule: selectedChallenge.rule,
                      points: snapshot.rules.points.challenge,
                    }
                  : null
              }
              maxSeconds={recordSecondsRemaining}
              mustWords={snapshot.sabotageCards
                .filter((card) => card.targetSeat === phonePlayer.seat && card.kind === 'must')
                .map((card) => card.word)}
              bannedWords={snapshot.sabotageCards
                .filter((card) => card.targetSeat === phonePlayer.seat && card.kind === 'banned')
                .map((card) => card.word)}
              bannedPoints={snapshot.rules.points.banned}
              readyCount={snapshot.readyPlayerIds.length}
              totalDefendants={
                snapshot.players.filter((player) => player.role === 'defendant' && player.connected)
                  .length
              }
              isRecordingPhase={
                recordingWindow.stage === 'capturing' &&
                Date.now() + liveStream.clockOffsetMs < recordingWindow.captureEndsAt
              }
              captureDeadlineMs={recordingWindow.captureEndsAt - liveStream.clockOffsetMs}
              resumeAsText={recordingWindow.stage !== 'capturing'}
              requestSttConfig={requestSttConfig}
              onLevel={(level) => {
                if (!playerToken) return
                void fetch(`/api/rooms/${roomCode}/recording-level`, {
                  method: 'POST',
                  headers: {
                    authorization: `Bearer ${playerToken}`,
                    'content-type': 'application/json',
                    'x-idempotency-key': crypto.randomUUID().replaceAll('-', ''),
                  },
                  body: JSON.stringify({ recordingId: recordingWindow.id, level }),
                  signal: AbortSignal.timeout(5000),
                }).catch(() => undefined)
              }}
              onSubmit={(sub) => uploadRecording(sub, recordingWindow.id)}
            />
            {lastSubmitText && (
              <p role="status" className="rounded-md bg-ink p-2 text-caption text-saved">
                {lastSubmitText}
              </p>
            )}
          </div>
        ) : activePhase === 'LOBBY' ? (
          <PhoneJoinView
            roomCode={roomCode}
            stageTitle={stageView?.text.title ?? t('app.name')}
            snapshot={snapshot}
            fakeMode={fakeMode}
            externalManagedReconnect
            externalPlayer={joinedPlayer}
            externalReconnecting={reconnecting}
            externalErrorCode={reconnectError}
            onJoined={handleJoined}
            onLeave={handleLeave}
          />
        ) : fakeMode &&
          snapshot &&
          displayPhonePlayer?.role === 'defendant' &&
          activePhase === 'SHOWTIME' ? (
          <Card variant="stage" className="flex flex-col gap-3 text-center">
            <h1 className="font-display text-title font-black text-marquee">
              {tCards('record.title')}
            </h1>
            <Pill tone="logic">{tCards('record.statusRecording')}</Pill>
            <p className="text-small text-cream-dim">
              {tCards('record.seatStatus', { seat: displayPhonePlayer.seat })}
            </p>
          </Card>
        ) : showJuryFlow && snapshot && displayPhonePlayer ? (
          <JuryPhaseRouter
            key={snapshot.sabotageRound}
            scoredTurnId={liveStream.lastTurnResult?.turnId}
            streamStatus={liveStream.status}
            liveTallies={liveStream.voteTalliesBySeat}
            roomCode={roomCode}
            snapshot={snapshot}
            player={displayPhonePlayer}
            playerToken={playerToken}
            clockOffsetMs={liveStream.clockOffsetMs}
            fakeMode={fakeMode}
          />
        ) : snapshot &&
          displayPhonePlayer &&
          activePhase === 'SABOTAGE' &&
          canThrowSabotage(snapshot, displayPhonePlayer) ? (
          <SabotagePhone
            key={snapshot.sabotageRound}
            roomCode={roomCode}
            snapshot={snapshot}
            player={displayPhonePlayer}
            playerToken={playerToken}
            fakeMode={fakeMode}
          />
        ) : snapshot &&
          displayPhonePlayer &&
          activePhase === 'PREP' &&
          displayPhonePlayer.role === 'defendant' ? (
          <PrepPhone
            roomCode={roomCode}
            snapshot={snapshot}
            player={displayPhonePlayer}
            playerToken={playerToken}
            clockOffsetMs={liveStream.clockOffsetMs}
            fakeMode={fakeMode}
          />
        ) : snapshot &&
          displayPhonePlayer &&
          activePhase === 'CHALLENGE' &&
          displayPhonePlayer.role === 'defendant' ? (
          <ChallengePhone
            key={snapshot.challengeRound}
            roomCode={roomCode}
            snapshot={snapshot}
            player={displayPhonePlayer}
            playerToken={playerToken}
            clockOffsetMs={liveStream.clockOffsetMs}
            fakeMode={fakeMode}
          />
        ) : snapshot && phonePlayer?.role === 'defendant' && order && activePhase === 'SHOWTIME' ? (
          <WaitingTurn snapshot={snapshot} order={order} playerId={phonePlayer.id} />
        ) : snapshot && phonePlayer && activePhase === 'RESULTS' ? (
          <SpeakerResult
            snapshot={snapshot}
            player={phonePlayer}
            turn={liveStream.turnResultsBySeat[phonePlayer.seat]}
            isWaiting={!apart.stageHost}
          />
        ) : activePhase === 'CLOSED' ? (
          <JuryRoomClosed />
        ) : twist && activePhase === 'TWIST' ? (
          <TwistCard text={twist} compact />
        ) : (
          <PhonePoster
            art={
              <Sticker
                id={PHASE_STICKER[activePhase] ?? 'sticker.hourglass'}
                size="lg"
                className="size-28!"
              />
            }
            title={tCards(`phase.${activePhase}`)}
          >
            <p className="text-body">{t(phaseHintKey(activePhase))}</p>
            {lastSubmitText && activePhase === 'SHOWTIME' && (
              <p className="rounded-md bg-ink p-2 text-caption text-saved">
                {t('pages.phoneJoin.lastSubmit', { text: lastSubmitText })}
              </p>
            )}
          </PhonePoster>
        )}
      </div>

      {!fakeMode && snapshot && playerToken && canComment && (
        <CommentBar
          roomCode={roomCode}
          playerToken={playerToken}
          maxChars={snapshot.rules.limits.heckleMaxChars}
          cooldownSeconds={snapshot.rules.limits.heckleCooldownSeconds}
        />
      )}

      {fakeMode && (
        <nav
          aria-label={t('pages.phoneJoin.phaseSwitcherAria')}
          className="flex flex-wrap items-center justify-center gap-1.5 rounded-card border-2 border-marquee bg-ink/90 p-2"
        >
          {(
            [
              'LOBBY',
              'SABOTAGE',
              'PREP',
              'RECORD',
              'LIVE',
              'SHOWTIME',
              'RUNOFF',
              'RESULTS',
              'CLOSED',
            ] as const
          ).map((ph) => (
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
    </PhoneShell>
  )
  if (!isApart || !snapshot) return controls
  return (
    <ApartFrame
      isActing={apart.isActing}
      hasControls={showJuryFlow}
      isSoundOn={apart.show.sound.isOn}
      onToggleSound={apart.show.sound.toggle}
      stage={
        <>
          <CommentFeed comments={liveStream.comments} />
          <RoomStage
            stageId={stageId}
            stageView={stageView}
            snapshot={snapshot}
            activePhase={apart.activePhase}
            liveStream={liveStream}
            turnResult={apart.turnResult}
            turnResultsBySeat={liveStream.turnResultsBySeat}
            direction={direction}
            show={apart.show}
            tale={apart.tale}
            lobby={
              <StageShell stageTitle={stageView?.text.title} showBackdrop>
                <p className="font-display text-display font-black text-balance text-cream">
                  {stageView?.text.tagline}
                </p>
              </StageShell>
            }
            host={apart.stageHost}
          />
        </>
      }
    >
      {controls}
    </ApartFrame>
  )
}
