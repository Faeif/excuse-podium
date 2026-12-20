import { type AssetId, assetUrl, hasAsset } from '@ep/assets'
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams, useSearch } from 'wouter'
import { stages } from '../content.ts'
import { PhoneJoinView } from '../features/phone-join/PhoneJoinView.tsx'
import {
  buildFakeLiveDemoPayload,
  buildFakeRoomSnapshot,
  FAKE_PHASE_ORDER,
  type FakeDisplayPhase,
  isFakeRoomEnabled,
} from '../lib/fakeRoom.ts'
import { useRoomStream } from '../lib/sse.ts'
import { detectInAppBrowser, getInAppBrowserBannerText } from '../lib/ua.ts'
import { Button, Card, PhoneShell, Pill } from '../ui/index.ts'
import { DefendantRecorder } from '../voice/DefendantRecorder.tsx'
import { LiveTalkStage } from '../voice/LiveTalkStage.tsx'
import { useLiveTalkSession } from '../voice/useLiveTalkSession.ts'

export function PhoneJoinPage() {
  const { t } = useTranslation()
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
  const [playerToken, setPlayerToken] = useState<string | null>(() => qs.get('token'))

  const { state: liveStream } = useRoomStream({
    roomCode,
    token: playerToken,
    enabled: !fakeMode && Boolean(playerToken),
  })

  const handleJoined = useCallback((result: { playerToken: string }) => {
    setPlayerToken(result.playerToken)
  }, [])

  const handleLeave = useCallback(() => {
    setPlayerToken(null)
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

  const activePhase: FakeDisplayPhase = fakeMode ? fakePhase : (snapshot?.phase ?? 'LOBBY')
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
    displayName: snapshot?.players[1]?.displayName ?? demoPayload.recorderDefendantName,
    sceneId: stageView?.spec.id ?? stageId,
    leadCharacterId: leadCastId,
    initialThreads: demoPayload.dmThreads,
    initialLine: demoPayload.characterLine,
  })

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
          liveTranscript={fakeMode ? '' : liveSession.liveTranscript}
          isConnected={fakeMode ? true : liveSession.isConnected}
          isAiSpeaking={fakeMode ? false : liveSession.isAiSpeaking}
          isUserSpeaking={fakeMode ? false : liveSession.isUserSpeaking}
          canSpeak={fakeMode ? true : liveSession.canSpeak}
          meters={demoPayload.meters}
          choices={demoPayload.choices}
          whispersRemaining={fakeMode ? 2 : liveSession.whispersRemaining}
          maxWhispers={2}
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
