import { describe, expect, it } from 'vitest'
import {
  BOX_STYLES,
  CreatedStory,
  compileCreatedStory,
  contrastRatio,
  deviceInWords,
  FINISH,
  findStoryProblems,
  matchSliderRange,
  matchTextInput,
  playTest,
  resolveStoryTheme,
  StoryDevice,
  unreachedEndings,
} from './index.ts'
import { runStoryTool } from './storyTools.ts'

function baseStory(): CreatedStory {
  return CreatedStory.parse({
    locale: 'th',
    title: 'คดีทดสอบ Open Engine',
    tagline: 'ทดสอบ 6 โหมดโต้ตอบและอุปกรณ์',
    theme: {
      boxStyle: 'courtroom',
      font: 'mono',
      hudStyle: 'rpg-bars',
      accent: '#dc2626',
    },
    cast: [
      {
        id: 'judge',
        name: 'ผู้พิพากษา',
        portrait: 'cast.classroom-r301.ajarn-pae.neutral',
        about: 'เข้มงวดแต่ยุติธรรม',
      },
    ],
    meters: [{ id: 'trust', label: 'ความน่าเชื่อถือ', start: 0, goal: 2 }],
    items: [
      {
        id: 'keycard',
        name: 'คีย์การ์ดลับ',
        asset: 'prop.usb-drive',
        note: 'เปิดประตูห้องเก็บหลักฐาน',
        device: {
          kind: 'terminal',
          title: 'Log Server',
          lockCode: 'แฮก2026',
          files: [{ name: 'access.log', body: '02:14 - DOOR OPENED BY JUDGE' }],
        },
        action: {
          label: 'กู้ข้อมูลลับ',
          consumable: false,
          change: { trust: 2 },
        },
      },
    ],
    scenes: [
      {
        id: 's1',
        name: 'ด่านรหัสผ่าน',
        backdrop: 'backdrop.classroom-r301',
        lines: [{ who: 'judge', say: 'บอกรหัสผ่านมาก่อนเข้าห้อง' }],
        after: {
          kind: 'input',
          prompt: 'รหัสผ่านคืออะไร?',
          accepted: ['เปิดประตู', 'open'],
          correct: { change: { trust: 2 }, next: 's2' },
          wrong: { change: { trust: -2 }, next: 's2' },
        },
      },
      {
        id: 's2',
        name: 'ด่านต่อราคา',
        backdrop: 'backdrop.classroom-r301',
        lines: [{ who: 'judge', say: 'จะวางเดิมพันเท่าไร?' }],
        after: {
          kind: 'slider',
          prompt: 'เลื่อนจำนวนเงิน',
          min: 0,
          max: 100,
          step: 10,
          unit: 'เหรียญ',
          ranges: [
            { min: 0, max: 49, outcome: { next: 's3' } },
            { min: 50, max: 100, outcome: { change: { trust: 1 }, next: 's3' } },
          ],
        },
      },
      {
        id: 's3',
        name: 'ด่านสอบปากคำ',
        backdrop: 'backdrop.classroom-r301',
        deals: [{ id: 'give-card', who: 'judge', gives: 'keycard' }],
        lines: [{ who: 'judge', say: 'อธิบายมาซิว่าทำไมถึงมาสาย' }],
        after: {
          kind: 'ask',
          prompt: 'ตอบหรือพูดเองก็ได้',
          timerSec: 15,
          timeoutNext: FINISH,
          options: [
            {
              id: 'opt-a',
              label: 'ยื่นหลักฐาน',
              watchers: ['judge'],
              next: 's4',
            },
            {
              id: 'opt-b',
              label: 'ยอมรับตรงๆ',
              next: FINISH,
            },
          ],
          say: {
            to: 'judge',
            mode: 'interrogate',
            goal: 'ชี้จุดขัดแย้งในคำให้การ',
            rubric: 'ถ้าจับพิรุธเวลา 02:14 ได้ให้ยอมรับ',
            outcomes: [
              { id: 'crack', label: 'จับโป๊ะได้', when: 'ชี้เรื่องเวลา 02:14', next: 's4' },
              { id: 'stall', label: 'ยังไม่ชัด', when: 'ตอบคลุมเครือ', next: FINISH },
            ],
            believed: { next: 's4' },
            doubted: { next: FINISH },
          },
        },
      },
      {
        id: 's4',
        name: 'ชูหลักฐาน',
        backdrop: 'backdrop.classroom-r301',
        lines: [{ who: 'judge', say: 'ไหนหลักฐานของคุณ?' }],
        after: {
          kind: 'evidence',
          prompt: 'เลือกหลักฐานจากกระเป๋า',
          targetWho: 'judge',
          matches: [{ itemId: 'keycard', outcome: { change: { trust: 3 }, next: 's5' } }],
          wrong: { change: { trust: -3 }, next: FINISH },
        },
      },
      {
        id: 's5',
        name: 'มินิเกมสะเดาะกลอน',
        backdrop: 'backdrop.classroom-r301',
        lines: [{ who: 'judge', say: 'รีบปลดล็อกก่อนหมดเวลา!' }],
        after: {
          kind: 'minigame',
          prompt: 'กดให้ตรงจังหวะ',
          widgetId: 'lockpick',
          timerSec: 10,
          outcomes: {
            great: { change: { trust: 4 }, next: FINISH },
            win: { change: { trust: 2 }, next: FINISH },
            lose: { change: { trust: -2 }, next: FINISH },
          },
        },
      },
    ],
    endings: [
      {
        id: 'win',
        title: 'ปิดคดีสำเร็จ',
        text: 'คุณชนะคดีอย่างงดงาม',
        tone: 'good',
        when: { meters: [{ id: 'trust', min: 2 }], picked: [] },
      },
      {
        id: 'fail',
        title: 'แพ้คดี',
        text: 'หลักฐานยังไม่พอ',
        tone: 'bad',
      },
    ],
  })
}

describe('Wave 1 Open Game Engine Contracts', () => {
  it('resolves all 8 box styles with WCAG AA contrast >= 4.5', () => {
    for (const boxStyle of BOX_STYLES) {
      const resolved = resolveStoryTheme({ boxStyle })
      expect(contrastRatio(resolved.surface, resolved.ink)).toBeGreaterThanOrEqual(4.5)
    }
    // Unreadable ink/surface gets auto-corrected
    const fixed = resolveStoryTheme({
      boxStyle: 'terminal',
      surface: '#111111',
      ink: '#181818',
    })
    expect(contrastRatio(fixed.surface, fixed.ink)).toBeGreaterThanOrEqual(4.5)
  })

  it('validates all 6 StoryDevice kinds and formats deviceInWords', () => {
    const devices = [
      StoryDevice.parse({
        kind: 'terminal',
        title: 'Server',
        lockCode: 'รหัส99',
        files: [{ name: 'a.txt', body: 'secret' }],
      }),
      StoryDevice.parse({
        kind: 'dossier',
        title: 'Case 01',
        pages: [{ heading: 'P1', body: 'Body', highlight: '02:14' }],
      }),
      StoryDevice.parse({
        kind: 'recorder',
        title: 'Radio',
        targetFreq: 98.5,
        clips: [{ label: 'Tape', transcript: 'Help me', secret: true }],
      }),
      StoryDevice.parse({
        kind: 'scanner',
        title: 'Lie Detector',
        meterId: 'trust',
        labels: { low: 'สงบ', mid: 'เริ่มลน', high: 'โกหก!' },
      }),
      StoryDevice.parse({ kind: 'custom', title: 'Bomb Panel', widgetId: 'bomb-1' }),
    ]
    for (const dev of devices) {
      expect(deviceInWords(dev).length).toBeGreaterThan(5)
    }
  })

  it('matches input text and slider ranges deterministically at $0', () => {
    expect(matchTextInput('  เปิดประตู  ', ['เปิดประตู', 'open'])).toBe(true)
    expect(matchTextInput('OPEN', ['เปิดประตู', 'open'], false)).toBe(true)
    expect(matchTextInput('OPEN', ['เปิดประตู', 'open'], true)).toBe(false)
    expect(
      matchSliderRange(75, [
        { min: 0, max: 49 },
        { min: 50, max: 100 },
      ]),
    ).toEqual({
      min: 50,
      max: 100,
    })
  })

  it('compiles, checks, and play-tests a multi-mode story cleanly with zero problems', () => {
    const story = baseStory()
    expect(findStoryProblems(story)).toEqual([])
    const graph = compileCreatedStory(story)
    expect(graph.theme?.boxStyle).toBe('courtroom')
    expect(unreachedEndings(story)).toEqual([])
    const result = playTest(story, 120)
    expect(result.endings.every((ending) => ending.share > 0)).toBe(true)
  })

  it('supports set_theme via STORY_TOOLS (MCP + Studio Chat)', () => {
    const story = baseStory()
    const out = runStoryTool(
      story,
      'set_theme',
      {
        boxStyle: 'retro-rpg',
        font: 'pixel',
        hudStyle: 'hearts',
        accent: '#38bdf8',
      },
      { hasPicture: () => true },
    )
    expect(out.ok).toBe(true)
    if (out.ok) {
      expect(out.story.theme?.boxStyle).toBe('retro-rpg')
      expect(out.story.theme?.hudStyle).toBe('hearts')
    }
  })
})
