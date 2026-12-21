import { type AssetId, assetUrl, hasAsset } from '@ep/assets'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams, useSearch } from 'wouter'
import { stages } from '../content.ts'
import { getRoomTokenStorageKey, PhoneJoinView } from '../features/phone-join/PhoneJoinView.tsx'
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
import { Button, Card, PhoneShell, Pill } from '../ui/index.ts'
import { DefendantRecorder } from '../voice/DefendantRecorder.tsx'
import { type LiveTalkBilling, LiveTalkStage } from '../voice/LiveTalkStage.tsx'
import { MAX_WHISPERS_PER_SCENE, useLiveTalkSession } from '../voice/useLiveTalkSession.ts'

export function PhoneJoinPage() {
  const { t, i18n } = useTranslation()
  const params = useParams<{ code: string }>()
  const search = useSearch()
  const qs = new URLSearchParams(search)
  const roomCode = (params.code ?? 'R327').toUpperCase()
  const stageId = qs.get('stage') ?? stages[0]?.spec.id ?? 'classroom-r301'
  const fakeMode = isFakeRoomEnabled(search)

  const initialFakePhase = (qs.get('phase') as FakeDisplayPhase | null) ?? 'RECORD'
  const [fakePhase, setFakePhase] = useState<FakeDisplayPhase>(
    FAKE_PHASE_ORDER.includes(initialFakePhase) ? initialFakePhase : 'RECORD',
  )
  const [lastSubmitText, setLastSubmitText] = useState<string | null>(null)
  const [savedPlayerName] = useState(readSavedPlayerName)

  const queryToken = qs.get('token')
  const tokenStorageKey = getRoomTokenStorageKey(roomCode)
  const [joinedToken, setJoinedToken] = useState<string | null>(() => {
    if (queryToken) return queryToken
    if (typeof window === 'undefined') return null
    try {
      return window.sessionStorage.getItem(tokenStorageKey)
    } catch {
      return null
    }
  })
  const playerToken = queryToken ?? joinedToken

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

  const { state: liveStream } = useRoomStream({
    roomCode,
    token: playerToken,
    enabled: !fakeMode && !directLiveMode && Boolean(playerToken),
  })

  const handleJoined = useCallback((result: { playerToken: string }) => {
    setJoinedToken(result.playerToken)
  }, [])

  const handleLeave = useCallback(() => {
    setJoinedToken(null)
  }, [])

  const snapshot = useMemo(
    () =>
      fakeMode
        ? buildFakeRoomSnapshot(
            roomCode,
            stageId,
            fakePhase === 'RECORD' || fakePhase === 'LIVE' ? 'PREP' : fakePhase,
          )
        : liveStream.snapshot,
    [fakeMode, roomCode, stageId, fakePhase, liveStream.snapshot],
  )

  const activePhase: FakeDisplayPhase = fakeMode
    ? fakePhase
    : (snapshot?.phase ?? (directLiveMode ? 'LIVE' : 'LOBBY'))
  const stageView = stages.find((s) => s.spec.id === (snapshot?.stageId ?? stageId)) ?? stages[0]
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

  return (
    <PhoneShell
      backgroundUrl={activePhase === 'LOBBY' ? null : bgUrl}
      topBanner={
        uaBanner ? (
          <div className="rounded-md border-2 border-ink bg-marquee px-3 py-2 font-display text-caption font-bold text-ink">
            {uaBanner}
          </div>
        ) : null
      }
    >
      {activePhase !== 'LOBBY' && (
        <header className="flex items-center justify-between gap-2">
          <Pill tone="marquee">{t('pages.phoneJoin.roomBadge', { code: roomCode })}</Pill>
          <Pill tone="logic">{activePhase}</Pill>
        </header>
      )}

      <div className="my-auto py-4">
        {activePhase === 'RECORD' ? (
          <DefendantRecorder
            displayName={demoPayload.recorderDefendantName}
            seat={1}
            situation={stageView?.text.tagline}
            mustWords={demoPayload.recorderMustWords}
            bannedWords={demoPayload.recorderBannedWords}
            readyCount={1}
            totalDefendants={1}
            onSubmit={(sub) =>
              setLastSubmitText(sub.transcript || t('pages.phoneJoin.voiceSubmittedFallback'))
            }
          />
        ) : activePhase === 'LOBBY' ? (
          <PhoneJoinView
            roomCode={roomCode}
            stageTitle={stageView?.text.title ?? t('app.name')}
            snapshot={snapshot}
            fakeMode={fakeMode}
            onJoined={handleJoined}
            onLeave={handleLeave}
          />
        ) : (
          /* Teammate phone slots: [GP-04] SABOTAGE, [GP-05] VOTE/JURY */
          <Card variant="stage" className="flex flex-col gap-3 text-center">
            <h1 className="font-display text-title font-black text-marquee">
              {t('pages.phoneJoin.phaseHeading', { phase: activePhase })}
            </h1>
            <p className="text-body text-cream-dim">
              {activePhase === 'SABOTAGE'
                ? t('pages.phoneJoin.phaseSabotageDesc')
                : activePhase === 'SHOWTIME'
                  ? t('pages.phoneJoin.phaseShowtimeDesc')
                  : t('pages.phoneJoin.phaseSyncingDesc')}
            </p>
            {lastSubmitText && (
              <p className="rounded-md bg-ink p-2 text-caption text-saved">
                {t('pages.phoneJoin.lastSubmit', { text: lastSubmitText })}
              </p>
            )}
          </Card>
        )}
      </div>

      {fakeMode && (
        <nav
          aria-label={t('pages.phoneJoin.phaseSwitcherAria')}
          className="flex flex-wrap items-center justify-center gap-1.5 rounded-card border-2 border-marquee bg-ink/90 p-2"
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
    </PhoneShell>
  )
}
