import { useState } from 'react'
import { Link, useParams, useSearch } from 'wouter'
import { stages } from '../content.ts'
import { Button, Card, Pill, StageFrame } from '../ui/index.ts'

export function RoomSetupPage() {
  const params = useParams<{ code: string }>()
  const search = useSearch()
  const initialStage =
    new URLSearchParams(search).get('stage') ?? stages[0]?.spec.id ?? 'classroom-r301'
  const [selectedStage, setSelectedStage] = useState(initialStage)
  const [mode, setMode] = useState<'party' | 'solo' | 'online'>('party')
  const roomCode = (params.code ?? 'R327').toUpperCase()

  return (
    <StageFrame>
      <div className="mx-auto flex max-w-2xl flex-col gap-6">
        <div>
          <Pill tone="marquee">ตั้งค่าห้อง · {roomCode}</Pill>
          <h1 className="mt-2 font-display text-display font-black italic text-cream">
            เตรียมเปิดเวที
          </h1>
        </div>

        {/* [GP-02 / OPS-06] Teammate slot: wire POST /api/rooms & sliders */}
        <Card variant="stage" className="flex flex-col gap-5">
          <div>
            <p className="font-display text-label font-bold text-marquee">โหมดการเล่น</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {(
                [
                  { id: 'party', label: 'จอใหญ่ปาร์ตี้ (ห้อง R301)' },
                  { id: 'solo', label: 'เล่นคนเดียวกับ AI สด' },
                  { id: 'online', label: 'ออนไลน์กับเพื่อน' },
                ] as const
              ).map((m) => (
                <Button
                  key={m.id}
                  size="sm"
                  variant={mode === m.id ? 'primary' : 'secondary'}
                  onClick={() => setMode(m.id)}
                >
                  {m.label}
                </Button>
              ))}
            </div>
          </div>

          <div>
            <p className="font-display text-label font-bold text-marquee">เลือกด่าน</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {stages.map((s) => (
                <Button
                  key={s.spec.id}
                  size="sm"
                  variant={selectedStage === s.spec.id ? 'saved' : 'secondary'}
                  onClick={() => setSelectedStage(s.spec.id)}
                >
                  {s.text.title}
                </Button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <Link href="/episodes">
              <Button variant="ghost">← กลับ</Button>
            </Link>
            <Link href={`/room/${roomCode}?fake=1&stage=${selectedStage}`}>
              <Button variant="primary" size="lg">
                เปิดเวทีเลย (พรีวิว ?fake=1) →
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    </StageFrame>
  )
}
