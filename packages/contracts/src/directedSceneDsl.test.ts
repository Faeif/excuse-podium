import { describe, expect, it } from 'vitest'
import {
  interpolateUserToken,
  parseDirectedSceneScript,
  serializeSceneToDirectedScript,
} from './directedSceneDsl.ts'

describe('directedSceneDsl', () => {
  const cast = [
    { id: 'yonhee', name: 'ยอนฮี' },
    { id: 'detective', name: 'สารวัตรวิน' },
  ]
  const mediaAssets = [
    {
      id: 'bg-1',
      name: 'ทางเดินเล่น',
      bucket: 'backdrop' as const,
      assetId: 'backdrop.campus-walkway',
      aiVisible: true,
    },
    {
      id: 'sfx-1',
      name: 'เสียงนก',
      bucket: 'situation_cg' as const,
      assetId: 'prop.envelope-sealed',
      aiVisible: true,
    },
  ]

  it('compiles 1 line = 1 frame with bg tags, character emotion, and {user} interpolation', () => {
    const script = [
      '{bg::ทางเดินเล่น}',
      'ทางเดินเล่นยามบ่าย สายลมพัดใบไม้ไหว',
      'ยอนฮี_ปกติ_ยิ้ม::"มาแล้วเหรอ {user}!"',
      '{user}::"ได้สิ เอาบัวรดน้ำมาด้วย"',
      'ประกาศ::"อีกสักครู่พิธีเปิดจะเริ่มขึ้น"',
    ].join('\n')

    const parsed = parseDirectedSceneScript(script, {
      cast,
      mediaAssets,
      playerName: 'ต้น',
    })

    expect(parsed.backdrop).toBe('backdrop.campus-walkway')
    expect(parsed.frameCount).toBe(4)
    expect(parsed.warnings).toHaveLength(0)
    expect(parsed.lines[0]).toEqual({ say: 'ทางเดินเล่นยามบ่าย สายลมพัดใบไม้ไหว' })
    expect(parsed.lines[1]).toEqual({ who: 'yonhee', say: 'มาแล้วเหรอ ต้น!', mood: 'happy' })
    expect(parsed.lines[2]?.say).toContain('ต้น')
    expect(parsed.lines[3]?.say).toContain('ประกาศ')
    // Line 1 is frame 0, line 2 is frame 1, line 3 is frame 2
    expect(parsed.lineToFrame).toEqual([0, 0, 1, 2, 3])
  })

  it('flags inline text after {bg::...} and unknown {sound::...} tags as warnings', () => {
    const script = ['{bg::ทางเดินเล่น} เปลวเทียนสั่นไหว', '{sound::ตูม}', '{bg::ชื่อที่ไม่มีอยู่จริง}'].join('\n')

    const parsed = parseDirectedSceneScript(script, { cast, mediaAssets })
    expect(parsed.warnings.map((w) => w.kind)).toEqual([
      'inline-token-text',
      'unknown-tag',
      'unknown-asset',
    ])
  })

  it('round-trips scenes cleanly into Directed-Scene DSL', () => {
    const serialized = serializeSceneToDirectedScript(
      {
        backdrop: 'backdrop.campus-walkway',
        lines: [{ say: 'ฝนตกหนักข้างนอก' }, { who: 'detective', say: 'ใครเปิดกล่องไวโอลิน?' }],
      },
      { cast, mediaAssets },
    )
    expect(serialized).toBe('{bg::ทางเดินเล่น}\nฝนตกหนักข้างนอก\nสารวัตรวิน::"ใครเปิดกล่องไวโอลิน?"')
    expect(interpolateUserToken('สวัสดี {user} และ {{user}}', 'มายด์')).toBe('สวัสดี มายด์ และ มายด์')
  })
})
