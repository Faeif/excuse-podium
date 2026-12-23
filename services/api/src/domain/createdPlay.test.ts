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
