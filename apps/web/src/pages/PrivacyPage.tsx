import { Link } from 'wouter'
import { Button, Card, Pill, StageFrame } from '../ui/index.ts'

export function PrivacyPage() {
  return (
    <StageFrame>
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <div>
          <Pill tone="saved">PDPA & ความปลอดภัยข้อมูลเสียง</Pill>
          <h1 className="mt-2 font-display text-display font-black italic text-cream">
            นโยบายความเป็นส่วนตัว
          </h1>
        </div>

        <Card variant="stage" className="flex flex-col gap-4 p-6">
          <section>
            <h2 className="font-display text-lead font-extrabold text-marquee">
              1. คลิปเสียงถูกลบอัตโนมัติภายใน 24 ชั่วโมง
            </h2>
            <p className="mt-1 text-body text-cream-dim">
              คลิปเสียงคำแก้ตัวที่คุณอัดระหว่างเล่นจะถูกเก็บชั่วคราวบน Cloud Storage
              เพื่อใช้เล่นซ้ำบนเวทีและถอดเสียงเท่านั้น ระบบมีนโยบายลบไฟล์เสียงทิ้งอัตโนมัติภายใน 1 วัน
              และไม่นำไปใช้เทรนโมเดล AI
            </p>
          </section>

          <section>
            <h2 className="font-display text-lead font-extrabold text-marquee">
              2. ผู้เล่นมือถือไม่ต้องสมัครบัญชี
            </h2>
            <p className="mt-1 text-body text-cream-dim">
              ผู้เล่นที่สแกน QR เข้าร่วมห้องใช้เพียงชื่อเล่นและโทเคนชั่วคราวของห้อง (หมดอายุอัตโนมัติใน 4 ชั่วโมง)
              เฉพาะโฮสต์ที่ต้องการสร้างและบันทึกตอนเท่านั้นที่ใช้บัญชี Better Auth
            </p>
          </section>

          <section>
            <h2 className="font-display text-lead font-extrabold text-marquee">
              3. การลบข้อมูลของฉัน
            </h2>
            <p className="mt-1 text-body text-cream-dim">
              โฮสต์สามารถลบบัญชีและตอนที่สร้างไว้ทั้งหมดได้จากหน้า ตั้งค่า → ข้อมูล &amp; ความเป็นส่วนตัว
            </p>
          </section>

          <div className="pt-2">
            <Link href="/">
              <Button variant="secondary">← กลับหน้าหลัก</Button>
            </Link>
          </div>
        </Card>
      </div>
    </StageFrame>
  )
}
