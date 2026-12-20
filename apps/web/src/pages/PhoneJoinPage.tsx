import { type AssetId, assetUrl, hasAsset } from '@ep/assets'
import { useMemo, useState } from 'react'
import { useParams, useSearch } from 'wouter'
import { stages } from '../content.ts'
import {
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

export function PhoneJoinPage() {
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

  const { state: liveStream } = useRoomStream({
    roomCode,
    token: qs.get('token'),
    enabled: !fakeMode,
  })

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

  const uaBanner = useMemo(() => {
    if (typeof navigator === 'undefined') return null
    return getInAppBrowserBannerText(detectInAppBrowser(navigator.userAgent))
  }, [])

  // Full-bleed Live Talk + In-Game Secret Phone DM
  if (activePhase === 'LIVE') {
    const lead = stageView?.spec.cast[0]
    const sideA = stageView?.spec.cast[1]
    const sideB = stageView?.spec.cast[2]
    const leadAsset = lead ? (`${lead.asset}.neutral` as AssetId) : null

    return (
      <div className="relative flex min-h-dvh flex-col">
        <LiveTalkStage
          sceneTitle={stageView?.text.title ?? 'ดาดฟ้าหมูกระทะ'}
          beatLabel="ฉาก 1/4"
          backgroundUrl={bgUrl}
          characterName={lead ? (stageView?.text.cast[lead.id]?.name ?? lead.id) : 'พิธีกร'}
          characterPortraitUrl={leadAsset && hasAsset(leadAsset) ? assetUrl(leadAsset, 768) : null}
          characterLine="อ้าว... ไหนบอกไปติวหนังสือไง ทำไมกลิ่นหมูกระทะลอยมาขนาดนี้ล่ะ?!"
          isConnected
          isAiSpeaking={false}
          isUserSpeaking={false}
          canSpeak
          meters={[
            { id: 'trust', label: 'ความเชื่อใจ', value: 62, max: 100, tone: 'saved' },
            { id: 'drama', label: 'ความงอน', value: 28, max: 100, tone: 'drama' },
          ]}
          choices={[
            { id: 'c1', label: 'มาซื้อให้เธอนั่นแหละ!', tone: 'sweet' },
            { id: 'c2', label: 'เพื่อนลากมาจริงๆ สาบาน!', tone: 'playful' },
            { id: 'c3', label: 'จมูกเธอเพี้ยนแล้ว นี่กลิ่นเทียนหอม!', tone: 'risky' },
          ]}
          whispersRemaining={2}
          maxWhispers={2}
          suspicionRisk={12}
          dmThreads={[
            ...(sideA
              ? [
                  {
                    characterId: sideA.id,
                    characterName: stageView?.text.cast[sideA.id]?.name ?? sideA.id,
                    roleLabel: 'เพื่อนร่วมแก๊ง · ช่วยเตี๊ยมได้',
                    unreadCount: 1,
                    turnsUsed: 0,
                    maxTurns: 2,
                    quickReplies: ['ช่วยยืนยันให้หน่อย!', 'เดี๋ยวเลี้ยงน้ำปั่น!'],
                    messages: [],
                  },
                ]
              : []),
            ...(sideB
              ? [
                  {
                    characterId: sideB.id,
                    characterName: stageView?.text.cast[sideB.id]?.name ?? sideB.id,
                    roleLabel: 'สายเม้าท์ · เสี่ยงหลุดความลับ',
                    unreadCount: 0,
                    isGossipRisk: true,
                    turnsUsed: 0,
                    maxTurns: 2,
                    quickReplies: ['อย่าเพิ่งบอกนะ!', 'เรื่องนี้ความลับสุดยอด'],
                    messages: [],
                  },
                ]
              : []),
          ]}
          onToggleTalk={() => {}}
          onSendTypedTurn={() => {}}
          onPickChoice={() => {}}
          onSendDm={() => {}}
        />

        {fakeMode && (
          <nav
            aria-label="Fake Phone Phase Switcher"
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
      backgroundUrl={bgUrl}
      topBanner={
        uaBanner ? (
          <div className="rounded-md border-2 border-ink bg-marquee px-3 py-2 font-display text-caption font-bold text-ink">
            {uaBanner}
          </div>
        ) : null
      }
    >
      <header className="flex items-center justify-between gap-2">
        <Pill tone="marquee">ห้อง {roomCode}</Pill>
        <Pill tone="logic">{activePhase}</Pill>
      </header>

      <div className="my-auto py-4">
        {activePhase === 'RECORD' ? (
          <DefendantRecorder
            displayName="บอส"
            seat={1}
            situation={stageView?.text.tagline}
            mustWords={['แฟลชไดรฟ์']}
            bannedWords={['ลืม']}
            readyCount={1}
            totalDefendants={1}
            onSubmit={(sub) => setLastSubmitText(sub.transcript || '(ส่งคลิปเสียงแล้ว)')}
          />
        ) : (
          /* Teammate phone slots: [GP-02] JOIN/LOBBY, [GP-04] SABOTAGE, [GP-05] VOTE/JURY */
          <Card variant="stage" className="flex flex-col gap-3 text-center">
            <h1 className="font-display text-title font-black text-marquee">
              จอมือถือ · เฟส {activePhase}
            </h1>
            <p className="text-body text-cream-dim">
              {activePhase === 'LOBBY' && '[GP-02 Slot] ฟอร์มกรอกชื่อเล่น + รอโฮสต์เริ่มเกม'}
              {activePhase === 'SABOTAGE' && '[GP-04 Slot] ลูกขุนเลือกโยนการ์ดคำต้องพูด/ต้องห้าม'}
              {activePhase === 'SHOWTIME' && '[GP-05 Slot] ลูกขุนกด Reaction สด + โหวต CAP! / รอด!'}
              {activePhase !== 'LOBBY' &&
                activePhase !== 'SABOTAGE' &&
                activePhase !== 'SHOWTIME' &&
                'รอซิงก์สถานะจากจอโฮสต์ผ่าน SSE...'}
            </p>
            {lastSubmitText && (
              <p className="rounded-md bg-ink p-2 text-caption text-saved">
                ส่งล่าสุด: “{lastSubmitText}”
              </p>
            )}
          </Card>
        )}
      </div>

      {fakeMode && (
        <nav
          aria-label="Fake Phone Phase Switcher"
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
