import { describe, expect, it } from 'vitest'
import { ActorVisual, CreatedStory, FINISH, partyStory, StageVisual } from './index.ts'

describe('Wave 2 ActorVisual, StageVisual & Party/Co-op Parity', () => {
  it('validates all 5 ActorVisual kinds and 3 StageVisual kinds', () => {
    const visuals = [
      ActorVisual.parse({ kind: 'portrait', motion: 'pngtuber', bounce: 1.5 }),
      ActorVisual.parse({
        kind: 'stickman-2d',
        ink: '#111111',
        accent: '#e11d48',
        headShape: 'anime-chibi',
        accessory: 'crown',
        prop: 'sword',
        style: 'neon',
      }),
      ActorVisual.parse({
        kind: 'pixel-2d',
        palette: ['#38bdf8', '#0f172a', '#fde68a', '#f43f5e'],
        archetype: 'detective',
        prop: 'flashlight',
      }),
      ActorVisual.parse({
        kind: 'blocky-3d',
        colors: { head: '#fbbf24', torso: '#2563eb', arms: '#fbbf24', legs: '#1e293b' },
        face: 'smug',
        hat: 'tophat',
        prop: 'gavel',
      }),
      ActorVisual.parse({ kind: 'custom-2d', rigId: 'dragon-rig', prop: 'none' }),
    ]
    expect(visuals).toHaveLength(5)

    const stages = [
      StageVisual.parse({ kind: 'backdrop' }),
      StageVisual.parse({ kind: 'stage-2d', effectId: 'acid-rain' }),
      StageVisual.parse({
        kind: 'stage-3d',
        preset: 'courtroom',
        lighting: 'noir',
        camera: 'dramatic-low',
      }),
    ]
    expect(stages).toHaveLength(3)
  })

  it('projects theme, stageVisual, cast visuals, and roleBriefs into SharedEpisode via partyStory()', () => {
    const story = CreatedStory.parse({
      locale: 'th',
      title: 'อย่าเพิ่งตัดสายสีแดง',
      tagline: 'Co-op 2 คน กู้ระเบิด 60 วิ',
      theme: { boxStyle: 'terminal', font: 'mono', hudStyle: 'gauge' },
      roleBriefs: [
        { seat: 1, title: 'คนกู้ระเบิด', secret: 'เห็นแผงสายไฟ 4 เส้น ห้ามตัดผิด' },
        { seat: 2, title: 'คนถือคู่มือ', secret: 'ถ้ามีสายเหลือง 2 เส้น ให้ตัดเส้นสุดท้าย' },
      ],
      cast: [
        {
          id: 'defuser',
          name: 'ช่างกู้',
          portrait: 'cast.classroom-r301.ajarn-pae.neutral',
          visual: { kind: 'stickman-2d', accessory: 'headset', prop: 'flashlight', style: 'clean' },
          about: 'มือสั่นแต่ใจสู้',
          speechExamples: ['สายไหนนะ?! แดงหรือแดงเข้ม?!'],
          stressResponse: 'fight',
        },
      ],
      meters: [],
      scenes: [
        {
          id: 's1',
          name: 'ห้องกู้ระเบิด',
          backdrop: 'backdrop.classroom-r301',
          stageVisual: { kind: 'stage-3d', preset: 'cyber-alley', lighting: 'neon' },
          lines: [{ who: 'defuser', say: 'เหลือ 60 วิแล้ว ตัดเส้นไหนดี!' }],
          after: {
            kind: 'ask',
            prompt: 'บอกเพื่อนว่าตัดเส้นไหน',
            options: [
              { id: 'a', label: 'สายสีแดง', next: FINISH },
              { id: 'b', label: 'สายสีฟ้า', next: FINISH },
            ],
          },
        },
      ],
      endings: [{ id: 'end', title: 'รอด!', text: 'ระเบิดดับทันเวลา', tone: 'good' }],
    })

    const party = partyStory('dont-cut-red-wire', story)
    expect(party).not.toBeNull()
    expect(party?.episode.theme?.boxStyle).toBe('terminal')
    expect(party?.episode.stageVisual?.kind).toBe('stage-3d')
    expect(party?.episode.cast[0]?.visual?.kind).toBe('stickman-2d')
    expect(party?.episode.roleBriefs).toHaveLength(2)
  })
})
