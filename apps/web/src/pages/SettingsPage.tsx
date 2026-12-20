import { useState } from 'react'
import { Link } from 'wouter'
import { HostAudioMixer } from '../sfx/mixer.ts'
import { Card, StageFrame } from '../ui/index.ts'

const TABS = [
  { id: 'audio', label: 'เสียง & เสียงพากย์' },
  { id: 'account', label: 'บัญชี' },
  { id: 'display', label: 'การแสดงผล' },
  { id: 'safety', label: 'เนื้อหา & ความปลอดภัย' },
  { id: 'data', label: 'ข้อมูล & ความเป็นส่วนตัว' },
  { id: 'about', label: 'เกี่ยวกับ & ข้อตกลง' },
] as const

export function SettingsPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('audio')
  const [mixer] = useState(() => new HostAudioMixer())
  const [mixState, setMixState] = useState(() => mixer.getState())

  const updateVolumes = (patch: { voice?: number; sfx?: number; music?: number }) => {
    mixer.setVolumes(patch)
    setMixState(mixer.getState())
  }

  return (
    <StageFrame>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
        <aside className="flex flex-col gap-2 md:col-span-3">
          <h1 className="mb-2 font-display text-display font-black italic text-cream">ตั้งค่า</h1>
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-11 cursor-pointer rounded-md px-4 py-2 text-left font-display text-label font-bold transition-colors ${
                tab === t.id
                  ? 'bg-ink-soft text-marquee'
                  : 'text-cream-dim hover:bg-ink-soft/50 hover:text-cream'
              }`}
            >
              {t.label}
            </button>
          ))}
        </aside>

        <section className="flex flex-col gap-4 md:col-span-9">
          {tab === 'audio' ? (
            <Card variant="stage" className="flex flex-col gap-5 p-6">
              <h2 className="font-display text-title font-extrabold text-cream">ระดับเสียง</h2>

              <div className="flex flex-col gap-4">
                {(
                  [
                    {
                      key: 'voice',
                      label: 'เสียงพูดตัวละคร',
                      val: mixState.voiceVolume,
                      onChange: (v: number) => updateVolumes({ voice: v }),
                    },
                    {
                      key: 'sfx',
                      label: 'เสียงเอฟเฟกต์',
                      val: mixState.sfxVolume,
                      onChange: (v: number) => updateVolumes({ sfx: v }),
                    },
                    {
                      key: 'music',
                      label: 'เพลงพื้นหลัง',
                      val: mixState.musicVolume,
                      onChange: (v: number) => updateVolumes({ music: v }),
                    },
                  ] as const
                ).map((row) => {
                  const pct = Math.round(row.val * 100)
                  return (
                    <label key={row.key} className="grid grid-cols-12 items-center gap-4">
                      <span className="col-span-4 font-display text-body font-bold text-cream">
                        {row.label}
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={pct}
                        aria-label={row.label}
                        onChange={(e) => row.onChange(Number(e.target.value) / 100)}
                        className="col-span-6 h-2 cursor-pointer accent-marquee"
                      />
                      <span className="col-span-2 text-right font-display text-body font-bold tabular-nums text-cream-dim">
                        {pct}%
                      </span>
                    </label>
                  )
                })}
              </div>

              <div className="border-t-2 border-ink pt-4">
                <label className="flex cursor-pointer items-center justify-between gap-4">
                  <div>
                    <p className="font-display text-body font-bold text-cream">
                      ลดเสียงเพลงตอนมีคนพูด
                    </p>
                    <p className="text-small text-cream-dim">ช่วยให้เสียงพากย์และเสียงเพื่อนชัดขึ้นอัตโนมัติ</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={mixState.autoDuckOnVoice}
                    onChange={(e) => {
                      mixer.setClarityOptions({ autoDuckOnVoice: e.target.checked })
                      setMixState(mixer.getState())
                    }}
                    className="size-6 cursor-pointer accent-saved"
                  />
                </label>
              </div>
            </Card>
          ) : (
            /* [GP-09] Teammate slot: account, display, safety, data delete, and about tabs */
            <Card variant="stage" className="flex flex-col gap-3 p-6">
              <h2 className="font-display text-title font-extrabold text-marquee">
                {TABS.find((t) => t.id === tab)?.label}
              </h2>
              <p className="text-body text-cream-dim">
                [GP-09 Slot] พื้นที่สำหรับตั้งค่าส่วนนี้ — ดูนโยบายความเป็นส่วนตัวได้ที่หน้า{' '}
                <Link href="/privacy" className="text-marquee underline">
                  /privacy
                </Link>
              </p>
            </Card>
          )}
        </section>
      </div>
    </StageFrame>
  )
}
