import { CreatedStory, FINISH } from '@ep/contracts'
import { createdSoloStory, loadSoloJudgePrompt, loadSoloRules } from '@ep/scenarios'
import { describe, expect, it } from 'vitest'
import { buildSoloJudgeMessages } from './soloJudge.ts'
import { playSoloTurn } from './soloPlay.ts'

function multiModeStory() {
  return createdSoloStory(
    CreatedStory.parse({
      locale: 'th',
      title: 'ภารกิจ 6 โหมด',
      tagline: 'ทดสอบเล่นจริงทุก move',
      theme: { boxStyle: 'terminal', font: 'mono', hudStyle: 'gauge' },
      cast: [
        {
          id: 'boss',
          name: 'บอส',
          portrait: 'cast.classroom-r301.ajarn-pae.neutral',
          about: 'ระแวงทุกอย่าง',
        },
      ],
      meters: [{ id: 'calm', label: 'ความนิ่ง', start: 0, goal: 2 }],
      items: [
        {
          id: 'usb',
          name: 'แฟลชไดรฟ์',
          asset: 'prop.usb-drive',
          device: {
            kind: 'terminal',
            title: 'USB Log',
            files: [{ name: 'log.txt', body: 'ok' }],
          },
          action: {
            label: 'เสียบแฟลชไดรฟ์',
            consumable: false,
            change: { calm: 2 },
            reply: { who: 'boss', say: 'นั่นไฟล์อะไรน่ะ!' },
          },
        },
      ],
      scenes: [
        {
          id: 's1',
          name: 'รหัส',
          backdrop: 'backdrop.classroom-r301',
          lines: [{ who: 'boss', say: 'พิมพ์รหัสมา' }],
          after: {
            kind: 'input',
            prompt: 'รหัสคือ?',
            accepted: ['alpha'],
            correct: { change: { calm: 1 }, next: 's2' },
            wrong: { change: { calm: -1 }, next: 's2' },
          },
        },
        {
          id: 's2',
          name: 'ต่อราคา',
          backdrop: 'backdrop.classroom-r301',
          deals: [{ id: 'd1', who: 'boss', gives: 'usb' }],
          lines: [{ who: 'boss', say: 'เสนอราคามา' }],
          after: {
            kind: 'slider',
            prompt: 'เลื่อนราคา',
            min: 0,
            max: 100,
            step: 5,
            unit: '฿',
            ranges: [
              { min: 0, max: 50, outcome: { next: 's3' } },
              { min: 51, max: 100, outcome: { change: { calm: 1 }, next: 's3' } },
            ],
          },
        },
        {
          id: 's3',
          name: 'ชูหลักฐาน',
          backdrop: 'backdrop.classroom-r301',
          lines: [{ who: 'boss', say: 'ส่งของมาดูสิ' }],
          after: {
            kind: 'evidence',
            prompt: 'เลือกของในกระเป๋า',
            matches: [{ itemId: 'usb', outcome: { change: { calm: 2 }, next: 's4' } }],
            wrong: { next: 's4' },
          },
        },
        {
          id: 's4',
          name: 'สอบปากคำ',
          backdrop: 'backdrop.classroom-r301',
          lines: [{ who: 'boss', say: 'ไหนลองอธิบายแผนของคุณสิ' }],
          after: {
            kind: 'ask',
            prompt: 'เจรจา',
            options: [],
            say: {
              to: 'boss',
              mode: 'negotiate',
              goal: 'ปิดดีลให้ได้ภายใน 1 ประโยค',
              rubric: 'ต้องมีตัวเลขชัดเจน',
              outcomes: [
                { id: 'deal-won', label: 'ปิดดีล', when: 'ข้อเสนอชัดเจน', next: 's5' },
                { id: 'deal-lost', label: 'ปัดตก', when: 'ไม่ชัดเจน', next: FINISH },
              ],
              believed: { next: 's5' },
              doubted: { next: FINISH },
            },
          },
        },
        {
          id: 's5',
          name: 'มินิเกม',
          backdrop: 'backdrop.classroom-r301',
          lines: [{ who: 'boss', say: 'กดให้ทัน!' }],
          after: {
            kind: 'minigame',
            prompt: 'กดปุ่ม',
            widgetId: 'qte-1',
            timerSec: 10,
            outcomes: {
              great: { change: { calm: 3 }, next: FINISH },
              win: { change: { calm: 1 }, next: FINISH },
              lose: { change: { calm: -2 }, next: FINISH },
            },
          },
        },
      ],
      endings: [
        {
          id: 'good',
          title: 'สำเร็จ',
          text: 'ผ่านทุกด่าน!',
          tone: 'good',
          when: { meters: [{ id: 'calm', min: 2 }], picked: [] },
        },
        { id: 'bad', title: 'พลาด', text: 'ลองใหม่', tone: 'bad' },
      ],
    }),
  )
}

describe('Wave 1 Solo Play & Generalized Judge Runtime', () => {
  const rules = loadSoloRules()

  it('plays through input -> deal -> use-item -> slider -> evidence -> generalized talk -> minigame', async () => {
    const story = multiModeStory()
    const t0 = await playSoloTurn(story, { kind: 'start' }, rules, async () => null)
    expect(t0.theme?.boxStyle).toBe('terminal')
    expect(t0.next.kind === 'answer' && t0.next.challenge?.kind).toBe('input')

    // 1. Input move ($0 deterministic)
    const t1 = await playSoloTurn(
      story,
      { kind: 'input', state: t0.state, text: 'ALPHA' },
      rules,
      async () => null,
    )
    expect(t1.next.kind === 'answer' && t1.next.challenge?.kind).toBe('slider')

    // 2. Deal to acquire USB device + verify devices payload
    const t2 = await playSoloTurn(
      story,
      { kind: 'deal', state: t1.state, deal: 'd1' },
      rules,
      async () => null,
    )
    expect(t2.devices?.usb?.kind).toBe('terminal')

    // 3. Active use-item action
    const t2b = await playSoloTurn(
      story,
      { kind: 'use-item', state: t2.state, item: 'usb' },
      rules,
      async () => null,
    )
    expect(t2b.beats[0]?.say).toBe('นั่นไฟล์อะไรน่ะ!')

    // 4. Slider move
    const t3 = await playSoloTurn(
      story,
      { kind: 'slider', state: t2b.state, value: 80 },
      rules,
      async () => null,
    )
    expect(t3.next.kind === 'answer' && t3.next.challenge?.kind).toBe('evidence')

    // 5. Evidence move
    const t4 = await playSoloTurn(
      story,
      { kind: 'evidence', state: t3.state, item: 'usb' },
      rules,
      async () => null,
    )
    expect(t4.next.kind === 'answer' && t4.next.say?.mode).toBe('negotiate')

    // Verify generalized judge prompt uses PLAYER_INPUT_ and passes goal/rubric/outcomes
    const msgs = buildSoloJudgeMessages(loadSoloJudgePrompt(), {
      story,
      locale: 'th',
      nodeId: t4.state.nodeId,
      excuse: 'เสนอ 100 บาทปิดดีลเลย',
      before: [],
      lastChance: false,
      mustDoubt: false,
    })
    expect(msgs.system).toContain('Interaction mode: negotiate')
    expect(msgs.user).toContain('PLAYER_INPUT_')
    expect(msgs.user).toContain('deal-won')

    // 6. Generalized talk move picking multi-outcome id
    const t5 = await playSoloTurn(
      story,
      { kind: 'say', state: t4.state, text: 'เสนอ 100 บาทปิดดีลเลย' },
      rules,
      async () => ({
        sway: 3,
        line: 'ตกลง ปิดดีล!',
        outcomeId: 'deal-won',
      }),
    )
    expect(t5.next.kind === 'answer' && t5.next.challenge?.kind).toBe('minigame')

    // 7. Minigame move -> Ending
    const t6 = await playSoloTurn(
      story,
      { kind: 'minigame', state: t5.state, outcome: 'great', score: 950 },
      rules,
      async () => null,
    )
    expect(t6.next.kind).toBe('ending')
    if (t6.next.kind === 'ending') {
      expect(t6.next.id).toBe('e-good')
    }
  })
})
