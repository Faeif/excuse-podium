import { useState } from 'react'
import { useSearch } from 'wouter'
import { stages } from '../content.ts'
import { Button, Card, Pill, StageFrame } from '../ui/index.ts'

const STEPS = [
  { id: 1, label: '1. เรื่อง & ฉาก' },
  { id: 2, label: '2. ตัวละคร & เสียง' },
  { id: 3, label: '3. กติกา & ฉากจบ' },
  { id: 4, label: '4. ทดลอง & เผยแพร่' },
] as const

export function CreatePage() {
  const search = useSearch()
  const remixOf = new URLSearchParams(search).get('remixOf')
  const sourceStage = remixOf ? stages.find((s) => s.spec.id === remixOf) : null
  const [step, setStep] = useState<number>(1)

  return (
    <StageFrame>
      <div className="flex flex-col gap-6">
        {sourceStage && (
          <Card
            variant="surface"
            className="flex flex-wrap items-center justify-between gap-2 border-marquee"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Pill tone="marquee">ก๊อปเฉพาะโครง · ไม่สปอยล์</Pill>
              <p className="font-display text-label font-bold text-cream">
                กำลังดัดแปลงจาก “{sourceStage.text.title}” — แต่งฉากจบลับใหม่ได้เต็มที่!
              </p>
            </div>
          </Card>
        )}

        <header className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="font-display text-display font-black italic text-cream">
            {sourceStage ? 'ดัดแปลงตอนของคุณ' : 'สร้างตอนใหม่'}
          </h1>
          <nav aria-label="Create Episode Steps" className="flex flex-wrap gap-2">
            {STEPS.map((s) => (
              <Button
                key={s.id}
                size="sm"
                variant={step === s.id ? 'primary' : 'secondary'}
                onClick={() => setStep(s.id)}
              >
                {s.label}
              </Button>
            ))}
          </nav>
        </header>

        {/* [GP-07] Teammate slot: replace step panels with full Create forms, AI Draft, VoiceProfile picker, Story Board, and Publish */}
        <Card variant="stage" className="flex min-h-72 flex-col justify-between gap-4">
          <div>
            <Pill tone="logic">ขั้นตอนที่ {step} / 4</Pill>
            <h2 className="mt-3 font-display text-title font-extrabold text-marquee">
              {STEPS[step - 1]?.label}
            </h2>
            <p className="mt-2 text-body text-cream-dim">
              {step === 1 && 'กำหนดชื่อเรื่อง สถานการณ์ตั้งต้น และพื้นหลังฉาก (หรือให้ AI ช่วยร่าง)'}
              {step === 2 && 'ตั้งค่าตัวละคร 3 ตัว บุคลิก สำเนียง/เสียงพากย์ Soniox TTS v2 และความสัมพันธ์'}
              {step === 3 && 'เลือกแกน Meter กติกาการ์ดคำ และโครงเรื่องแบบหลายฉากจบ'}
              {step === 4 &&
                'ทดลองแก้ตัวกับ AI จริง เลือกเพลงพื้นหลัง (CC0 / YouTube / อัปโหลด) และตั้งค่าสิทธิ์ก๊อปไปแก้'}
            </p>
          </div>

          <div className="flex items-center justify-between gap-3">
            <Button
              variant="secondary"
              disabled={step === 1}
              onClick={() => setStep((prev) => Math.max(1, prev - 1))}
            >
              ← ย้อนกลับ
            </Button>
            <Button
              variant="primary"
              disabled={step === 4}
              onClick={() => setStep((prev) => Math.min(4, prev + 1))}
            >
              ถัดไป →
            </Button>
          </div>
        </Card>
      </div>
    </StageFrame>
  )
}
