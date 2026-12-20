import { useMemo, useState } from 'react'
import { useParams, useSearch } from 'wouter'
import { stages } from '../content.ts'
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

  return (
    <StageFrame fullBleed hideNav>
      <div className="relative flex min-h-dvh flex-1 flex-col bg-ink text-cream">
        <PackTransition
          visible={activePhase === 'EYECATCH'}
          stageId={stageView?.spec.id ?? stageId}
          title={stageView?.text.title ?? 'Excuse Podium'}
          subtitle={stageView?.text.tagline}
          onComplete={fakeMode ? () => setFakePhase('SABOTAGE') : undefined}
        />

        {activePhase === 'SHOWTIME' ? (
          <div className="flex flex-1">
            <ShowtimeStage
              stageId={stageView?.spec.id}
              stageTitle={stageView?.text.title ?? 'Excuse Podium'}
              defendantName={snapshot?.players[1]?.displayName ?? 'จำเลย 1'}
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
                  `ผู้เล่น ${idx + 1}`,
                totalScore: s.totalScore,
                mysteryHidden: s.mysteryHidden,
                active: idx === 0,
              }))}
              reactions={liveStream.reactions}
              onNext={fakeMode ? () => setFakePhase('RESULTS') : undefined}
            />
          </div>
        ) : (
          <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-between gap-6 p-6">
            <header className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="font-display text-title font-black italic text-marquee">
                  EXCUSE PODIUM
                </span>
                <Pill tone="marquee">ห้อง {roomCode}</Pill>
                <Pill tone="logic">{activePhase}</Pill>
              </div>
              <Pill
                tone={fakeMode ? 'chaos' : liveStream.status === 'connected' ? 'saved' : 'onair'}
              >
                {fakeMode ? 'โหมดพรีวิว ?fake=1' : liveStream.status}
              </Pill>
            </header>

            {/* Teammate phase slots: [GP-02] LOBBY, [GP-04] SABOTAGE/PREP/CHALLENGE, [OPS-03] RUNOFF/RESULTS */}
            <Card
              variant="stage"
              className="my-auto flex flex-col items-center gap-4 p-8 text-center"
            >
              <Pill tone="marquee">{stageView?.text.title}</Pill>
              <h1 className="font-display text-display font-black text-cream">
                จอใหญ่โฮสต์ · เฟส {activePhase}
              </h1>
              <p className="max-w-xl text-lead text-cream-dim">
                {activePhase === 'LOBBY' &&
                  '[GP-02 Slot] แสดง QR Code เข้าร่วมห้อง + รายชื่อจำเลย/ลูกขุนที่เชื่อมต่อแล้ว'}
                {activePhase === 'SABOTAGE' &&
                  '[GP-04 Slot] นับถอยหลังโยนการ์ดคำต้องพูด/ต้องห้ามแบบเรียลไทม์'}
                {activePhase === 'PREP' &&
                  '[GP-04 Slot] จำเลยเตรียมตัว & กด READY ครบทุกคนเพื่อข้ามไปอัดเสียงพร้อมกัน'}
                {activePhase === 'RECORD' &&
                  'เงียบสนิท 15 วิ (ADR-008) — จำเลยกำลังอัดเสียงแก้ตัวพร้อมกันบนมือถือ!'}
                {activePhase === 'LIVE' &&
                  'โหมดคุยสด Full-Duplex — AI กำลังโต้ตอบสดผ่าน LiveKit + Soniox'}
                {activePhase === 'RUNOFF' && '[OPS-03 Slot] ชิงดำคะแนนสูสี — ลูกขุนโหวตตัดสินรอบสุดท้าย'}
                {activePhase === 'RESULTS' &&
                  '[OPS-03 Slot] เฉลยคะแนน 0-1000, ฉายาประจำรอบ, และ Ending Card'}
              </p>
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
            aria-label="Fake Room Phase Switcher"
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
