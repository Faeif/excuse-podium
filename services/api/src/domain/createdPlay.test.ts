import { CreatedStory, type SoloTurnResponse, storyAround } from '@ep/contracts'
import { createdSoloStory, loadSoloRules } from '@ep/scenarios'
import { describe, expect, test } from 'vitest'
import { type Ask, InvalidSoloMoveError, playSoloTurn } from './soloPlay.ts'

const EXCUSE = 'แมวมันหิวมากเลยแม่ หนูห้ามไม่ทันจริงๆ'
const base = {
  locale: 'th',
  title: 'เค้กวันเกิดแม่',
  tagline: 'แมวเห็นทุกอย่าง',
  cast: [{ id: 'mom', name: 'แม่', portrait: 'avatar.f2-cafe', about: 'ใจอ่อนเรื่องแมว' }],
  meters: [{ id: 'trust', label: 'ความเชื่อใจ', start: 0, goal: 4 }],
  scenes: [
    {
      id: 'kitchen',
      name: 'ครัว',
      backdrop: 'backdrop.dorm-kitchen',
      lines: [{ who: 'mom', say: 'เค้กหายไปไหน' }],
      after: {
        kind: 'ask',
        prompt: 'จะตอบยังไง',
        options: [
          {
            id: 'cat',
            label: 'แมวกิน',
            change: { trust: 2 },
            reply: { who: 'mom', say: 'แมวเราแพ้นมนะ' },
            next: 'yard',
          },
          { id: 'sorry', label: 'ขอโทษ', next: 'finish' },
          {
            id: 'bribe',
            label: 'ติดสินบน',
            needs: { meters: [{ id: 'trust', min: 9 }] },
            next: 'finish',
          },
        ],
      },
    },
    {
      id: 'yard',
      name: 'หน้าบ้าน',
      backdrop: 'backdrop.temple-fair',
      lines: [{ say: 'แม่เดินตามออกมา' }],
      after: {
        kind: 'ask',
        prompt: 'อธิบายสิ',
        options: [],
        say: {
          to: 'mom',
          believed: {
            change: { trust: 2 },
            reply: { who: 'mom', say: 'ก็ได้ เชื่อก็ได้' },
            next: 'finish',
          },
          doubted: { change: { trust: -2 }, next: 'finish' },
        },
      },
    },
  ],
  endings: [
    {
      id: 'hug',
      title: 'กอดกัน',
      text: 'แม่ใจอ่อน',
      tone: 'good',
      when: { meters: [{ id: 'trust', min: 4 }] },
    },
    { id: 'dishes', title: 'ล้างจาน', text: 'หนึ่งเดือนเต็ม', tone: 'bad' },
  ],
}
type Rules = { judge?: string; rounds?: number; strictness?: string }

const nobody: Ask = async () => null
const swaying =
  (...sways: number[]): Ask =>
  async ({ before }) => ({ sway: sways[before.length] ?? 0, line: 'อืม' })

function player(rules: Rules = {}, ask: Ask = nobody, words: object = {}) {
  const story = createdSoloStory(CreatedStory.parse({ ...base, rules, words }))
  const move = (request: Parameters<typeof playSoloTurn>[1]) =>
    playSoloTurn(story, request, loadSoloRules(), ask)
  const start = () => move({ kind: 'start' })
  const pick = ({ state }: SoloTurnResponse, option: number) =>
    move({ kind: 'choice', state, option })
  const say = ({ state }: SoloTurnResponse, text = EXCUSE) => move({ kind: 'say', state, text })
  return { start, pick, say, toYard: async () => pick(await start(), 0) }
}

describe('playing a story a creator made', () => {
  test('hides an answer whose condition is not met, and refuses it', async () => {
    const { start, pick } = player()
    const turn = await start()
    if (turn.next.kind !== 'answer') throw new Error('expected an answer')
    expect(turn.next.options.map(({ label }) => label)).toEqual(['แมวกิน', 'ขอโทษ'])
    await expect(pick(turn, 2)).rejects.toThrow(InvalidSoloMoveError)
  })

  test('answers right away in the same place, then moves to the next scene', async () => {
    const { toYard } = player()
    const { beats, meters } = await toYard()
    expect(beats.map(({ who, say, place }) => [who, say, place.name])).toEqual([
      ['you', 'แมวกิน', 'ครัว'],
      ['mom', 'แมวเราแพ้นมนะ', 'ครัว'],
      [undefined, 'แม่เดินตามออกมา', 'หน้าบ้าน'],
    ])
    expect(meters).toEqual([{ label: 'ความเชื่อใจ', value: 60, goal: 70, change: 10 }])
  })

  test('a scene can ask for the player’s own words only', async () => {
    const { toYard, say } = player({}, swaying(2, 2))
    const yard = await toYard()
    expect(yard.next).toMatchObject({ options: [], say: { to: 'แม่', talk: { left: 3 } } })
    const undecided = await say(yard)
    expect(undecided.beats.map(({ place }) => place.name)).toEqual(['หน้าบ้าน', 'หน้าบ้าน'])
    expect((await say(undecided)).next).toMatchObject({ kind: 'ending', id: 'e-hug' })
  })

  test('without an AI reply the written reply is used and a fair excuse works', async () => {
    const { toYard, say } = player()
    const turn = await say(await toYard())
    expect(turn.verdict).toEqual({ believed: true })
    expect(turn.beats.at(-1)?.say).toBe('ก็ได้ เชื่อก็ได้')
    expect(turn.next).toMatchObject({ id: 'e-hug' })
  })
})

describe('an old lie', () => {
  const quoting = CreatedStory.parse({
    ...base,
    oldLies: [{ id: 'late', who: 'mom', ask: 'เมื่อวานไปไหน', ideas: ['ช่วยแมว'] }],
    endings: base.endings.map((ending) => ({ ...ending, text: 'ที่แท้ก็ {lie}' })),
  })
  const run = async (said?: string) => {
    const story = createdSoloStory(quoting)
    const move = (request: Parameters<typeof playSoloTurn>[1]) =>
      playSoloTurn(story, request, loadSoloRules(), nobody)
    const start = await move({ kind: 'start' })
    const before = said && { who: 'mom', ask: 'เมื่อวานไปไหน', said }
    const state = { ...start.state, ...(before && { before }) }
    const yard = await move({ kind: 'choice', state, option: 0 })
    const { next, state: last } = await move({ kind: 'say', state: yard.state, text: EXCUSE })
    return { text: next.kind === 'ending' && next.text, last }
  }

  test('is quoted in the player’s own words until the end', async () => {
    const { text, last } = await run('ติดอยู่บนต้นมะม่วง')
    expect(text).toBe('ที่แท้ก็ ติดอยู่บนต้นมะม่วง')
    expect(last.before?.said).toBe('ติดอยู่บนต้นมะม่วง')
  })

  test('falls back to the writer’s idea when nobody was asked', async () => {
    expect((await run()).text).toBe('ที่แท้ก็ ช่วยแมว')
  })
})

describe('the rules a creator sets', () => {
  test('decide how many times the player may argue', async () => {
    const { toYard, say } = player({ rounds: 1 }, swaying(1))
    expect((await say(await toYard())).verdict).toEqual({ believed: true })
  })

  test.each([
    ['easy', 0, true],
    ['normal', 0, false],
    ['normal', 1, true],
    ['strict', 1, false],
    ['strict', 2, true],
  ])('%s listener after a reply of %i: believed %s', async (strictness, sway, believed) => {
    const { toYard, say } = player({ rounds: 1, strictness }, swaying(sway))
    expect((await say(await toYard())).verdict?.believed).toBe(believed)
  })

  test('can leave it to the mission words, without asking any AI', async () => {
    const never: Ask = async () => {
      throw new Error('no AI in this story')
    }
    const { toYard, say } = player({ judge: 'words' }, never, { must: ['แมว'], banned: ['อ้วน'] })
    const yard = await toYard()
    expect(yard.next).not.toHaveProperty('say.talk')
    expect((await say(yard)).verdict).toEqual({ believed: true, word: 'แมว' })
    expect((await say(yard, `${EXCUSE} อ้วน`)).verdict?.reason).toBe('banned-word')
    expect((await say(yard, 'หนูไม่รู้เรื่องอะไรเลยจริงๆ')).verdict?.reason).toBe('no-word')
  })
})

describe('trying one question on its own', () => {
  const story = CreatedStory.parse({ ...base, title: '', endings: base.endings.slice(0, 1) })

  test('works before the rest of the story is finished', () => {
    const alone = storyAround(story, 'yard')
    expect(alone?.scenes.map(({ id }) => id)).toEqual(['yard'])
    expect(() => alone && createdSoloStory(alone)).not.toThrow()
  })

  test('needs a question somebody listens to', () => {
    expect(storyAround(story, 'kitchen')).toBeNull()
    expect(storyAround(story, 'nowhere')).toBeNull()
  })
})

describe('what lies in a place, and what characters remember', () => {
  const phone = {
    owner: 'พี่บอล',
    lock: { code: '0412', hint: 'วันเกิดแม่' },
    chats: [{ with: 'ร้านเค้ก', messages: [{ mine: true, text: 'เอาก้อนเดิมอีกก้อนครับ' }] }],
  }
  const things = [
    { id: 'phone', name: 'มือถือพี่บอล', asset: 'prop.phone-cracked', x: 40, y: 80, size: 7, phone },
    { id: 'fork', name: 'ส้อม', asset: 'prop.mug-lipstick', x: 60, y: 80, size: 7, note: 'มีครีมติด' },
  ]
  const [kitchen, yard] = base.scenes
  const story = createdSoloStory(
    CreatedStory.parse({ ...base, scenes: [{ ...kitchen, things }, yard] }),
  )
  const move = (request: Parameters<typeof playSoloTurn>[1], ask: Ask = nobody) =>
    playSoloTurn(story, request, loadSoloRules(), ask)
  const atYard = async () => {
    const { state } = await move({ kind: 'start' })
    const found = { ...state, clues: ['phone'] }
    return (await move({ kind: 'choice', state: found, option: 0 })).state
  }

  test('a phone travels once per turn, and stays with whoever found it', async () => {
    const start = await move({ kind: 'start' })
    expect(start.beats[0]?.place.things?.[0]).toMatchObject({ id: 'phone', isPhone: true })
    expect(JSON.stringify(start.beats)).not.toContain('ก้อนเดิม')
    expect(Object.keys(start.phones ?? {})).toEqual(['phone'])
    const later = await move({ kind: 'say', state: await atYard(), text: EXCUSE })
    expect(later.found?.map(({ id }) => id)).toEqual(['phone'])
    expect(later.phones?.phone?.chats[0]?.with).toBe('ร้านเค้ก')
  })

  test('holding a phone up shows what is on it, but only to whoever found it', async () => {
    const shown: unknown[] = []
    const ask: Ask = async (heard) => {
      shown.push(heard.shown)
      return { sway: 1, line: 'หา!' }
    }
    const state = await atYard()
    await move({ kind: 'say', state, text: EXCUSE, show: 'phone' }, ask)
    await move({ kind: 'say', state, text: EXCUSE, show: 'fork' }, ask)
    expect(shown).toEqual([
      { name: 'มือถือพี่บอล', note: 'พี่บอล > ร้านเค้ก: เอาก้อนเดิมอีกก้อนครับ' },
      undefined,
    ])
  })

  test('proof convinces once even without an AI, and a second time it is only talk', async () => {
    const state = await atYard()
    const proven = await move({ kind: 'say', state, text: EXCUSE, show: 'phone' })
    expect(JSON.stringify(proven.beats)).toContain('ก็ได้ เชื่อก็ได้')
    const stale = { ...state, usedWords: proven.state.usedWords }
    const again = await move({ kind: 'say', state: stale, text: EXCUSE, show: 'phone' })
    expect(again).toEqual(await move({ kind: 'say', state: stale, text: EXCUSE }))
  })

  test('a claim is noted once, and carried into every later answer', async () => {
    const heard: unknown[] = []
    const ask: Ask = async ({ memory }) => {
      heard.push(memory)
      return { sway: 0, line: 'จริงเหรอ', remember: 'นอนอยู่ตอนตีหนึ่ง' }
    }
    const first = await move({ kind: 'say', state: await atYard(), text: EXCUSE }, ask)
    const note = { to: 'mom', fact: 'นอนอยู่ตอนตีหนึ่ง' }
    expect(first).toMatchObject({ noted: note, state: { memory: [note] } })
    const second = await move({ kind: 'say', state: first.state, text: EXCUSE }, ask)
    expect(second.noted).toBeUndefined()
    expect(second.state.memory).toEqual([note])
    expect(heard).toEqual([undefined, [note]])
  })

  test('only the latest claims are kept', async () => {
    const memory = Array.from({ length: 12 }, (_, i) => ({ to: 'mom', fact: `เรื่องที่ ${i}` }))
    const state = { ...(await atYard()), memory }
    const ask: Ask = async () => ({ sway: 0, line: 'อืม', remember: 'เรื่องใหม่' })
    const next = await move({ kind: 'say', state, text: EXCUSE }, ask)
    expect(next.state.memory).toHaveLength(12)
    expect(next.state.memory?.at(-1)?.fact).toBe('เรื่องใหม่')
    expect(next.state.memory?.[0]?.fact).toBe('เรื่องที่ 1')
  })
})

describe('a story in parts', () => {
  const second = createdSoloStory(
    CreatedStory.parse({
      ...base,
      follows: {
        story: 'mums-cake',
        title: 'เค้กวันเกิดแม่',
        part: 2,
        openings: [
          { ending: 'hug', lines: [{ who: 'mom', say: 'เมื่อวานบอกว่า {lie} ใช่ไหม' }] },
          { lines: [{ say: 'วันต่อมา' }] },
        ],
      },
    }),
  )
  const told = { who: 'mom', ask: 'อธิบายสิ', said: 'แมวหิว' }
  const memory = [
    { to: 'mom', fact: 'มีแมว' },
    { to: 'stranger', fact: 'ไม่ได้อยู่ในตอนนี้' },
  ]
  const start = (came?: Parameters<typeof playSoloTurn>[4]) =>
    playSoloTurn(second, { kind: 'start' }, loadSoloRules(), nobody, came)

  test('opens with what the last ending led to, and quotes what was said there', async () => {
    const turn = await start({ ending: 'e-hug', title: 'กอดกัน', told, memory })
    expect(turn.beats.map(({ say }) => say)).toEqual(['เมื่อวานบอกว่า แมวหิว ใช่ไหม', 'เค้กหายไปไหน'])
    expect(turn.recap).toEqual({ part: 2, title: 'เค้กวันเกิดแม่', ending: 'กอดกัน', said: 'แมวหิว' })
    expect(turn.state.before).toEqual(told)
    expect(turn.state.memory).toEqual([{ to: 'mom', fact: 'มีแมว' }])
  })

  test('never quotes somebody who only tapped', async () => {
    const turn = await start({ ending: 'e-hug', title: 'กอดกัน' })
    expect(turn.beats.map(({ say }) => say)).toEqual(['เค้กหายไปไหน'])
  })

  test('opens for everybody else too', async () => {
    const other = await start({ ending: 'e-dishes', title: 'ล้างจาน' })
    expect(other.beats[0]?.say).toBe('วันต่อมา')
    expect((await start()).recap).toBeUndefined()
  })

  test('keeps the last excuse for the next part, short enough to be quoted', async () => {
    const { state } = await start()
    const yard = await playSoloTurn(
      second,
      { kind: 'choice', state, option: 0 },
      loadSoloRules(),
      nobody,
    )
    const text = `แมว${'หิว'.repeat(40)}`
    const end = await playSoloTurn(
      second,
      { kind: 'say', state: yard.state, text },
      loadSoloRules(),
      nobody,
    )
    expect(end.state.told?.who).toBe('mom')
    expect([...(end.state.told?.said ?? '')]).toHaveLength(60)
  })
})
