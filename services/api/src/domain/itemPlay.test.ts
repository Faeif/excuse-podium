import {
  CreatedStory,
  findStoryProblems,
  playTest,
  type SoloState,
  type SoloTurnRequest,
  unreachedEndings,
} from '@ep/contracts'
import { removeItem, removeThing } from '@ep/contracts/story-edit'
import { runStoryTool } from '@ep/contracts/story-tools'
import { createdSoloStory, loadSoloRules } from '@ep/scenarios'
import { describe, expect, test } from 'vitest'
import type { SoloReaction } from './soloJudge.ts'
import { type Ask, InvalidSoloMoveError, playSoloTurn } from './soloPlay.ts'

const ask = (prompt: string, extra: object = {}) => ({ kind: 'ask', prompt, options: [], ...extra })
const spot = { x: 30, y: 90, size: 10 }

/** A lamp to buy, a wall to shine it on, a guard who opens the roof for whoever knows. */
const story = CreatedStory.parse({
  locale: 'th',
  title: 'ไฟดับ',
  tagline: 'ใครทำ',
  cast: [
    { id: 'aunt', name: 'ป้าร้านชำ', portrait: 'avatar.f2-cafe', about: 'งก' },
    { id: 'guard', name: 'ลุงยาม', portrait: 'avatar.m1-boy', about: 'ง่วง' },
  ],
  meters: [{ id: 'money', label: 'เงิน', start: -6, goal: 0 }],
  items: [
    { id: 'lamp', name: 'ไฟม่วง', asset: 'prop.uv-lamp', tool: { kind: 'uv', how: 'ส่องหารอยลับ' } },
    { id: 'writing', name: 'รอยเขียนลับ', asset: 'prop.sticky-notes', note: 'ดาดฟ้า ตีสอง' },
    { id: 'key', name: 'กุญแจดาดฟ้า', asset: 'prop.old-key' },
    { id: 'coffee', name: 'กาแฟ', asset: 'prop.mug-lipstick' },
  ],
  map: [{ scene: 'shop' }, { scene: 'hall' }, { scene: 'roof', needs: { found: ['key'] } }],
  scenes: [
    {
      id: 'shop',
      name: 'ร้านชำ',
      backdrop: 'backdrop.convenience-store-2am',
      lines: [{ who: 'aunt', say: 'ซื้ออะไร' }],
      after: ask('จะเอาอะไร'),
      deals: [
        {
          id: 'buy-lamp',
          who: 'aunt',
          price: { meter: 'money', amount: 3 },
          gives: 'lamp',
          reply: { who: 'aunt', say: 'ไม่รับคืนนะ' },
        },
        { id: 'buy-gold', who: 'aunt', price: { meter: 'money', amount: 9 }, gives: 'coffee' },
      ],
    },
    {
      id: 'hall',
      name: 'โถง',
      backdrop: 'backdrop.dorm-night',
      things: [
        {
          id: 'wall',
          name: 'กำแพง',
          asset: 'prop.pinboard',
          ...spot,
          hidden: { gives: 'writing', with: 'lamp', hint: 'มีคราบจางๆ' },
        },
      ],
      lines: [{ who: 'guard', say: 'หาว' }],
      after: ask('คุยกับลุง', {
        say: { to: 'guard', believed: { next: 'finish' }, doubted: { next: 'hall' } },
      }),
      deals: [
        {
          id: 'get-key',
          who: 'guard',
          wants: 'writing',
          gives: 'key',
          reply: { who: 'guard', say: 'ลายมือผีนี่หว่า เอากุญแจไป' },
        },
        { id: 'get-coffee', who: 'guard', gives: 'coffee', byTalk: true },
      ],
    },
    {
      id: 'roof',
      name: 'ดาดฟ้า',
      backdrop: 'backdrop.rooftop-bar',
      lines: [{ say: 'ลมแรง' }],
      after: ask('ทำอะไรต่อ', {
        options: [
          { id: 'jump', label: 'ตะโกน', next: 'finish' },
          { id: 'sit', label: 'นั่ง', next: 'finish' },
        ],
      }),
    },
  ],
  endings: [
    {
      id: 'truth',
      title: 'รู้ความจริง',
      text: 'บนดาดฟ้า',
      tone: 'good',
      when: { found: ['key'] },
    },
    { id: 'out', title: 'กลับบ้าน', text: 'ง่วง', tone: 'bad' },
  ],
  words: { must: [], banned: [] },
})

const solo = createdSoloStory(story)
const rules = loadSoloRules()
const nobody: Ask = async () => null
const play = (move: SoloTurnRequest['move'], listen: Ask = nobody) =>
  playSoloTurn(solo, move, rules, listen)
const at = async (...moves: ((state: SoloState) => SoloTurnRequest['move'])[]) => {
  let turn = await play({ kind: 'start' })
  for (const move of moves) turn = await play(move(turn.state))
  return turn
}
const walk = (to: string) => (state: SoloState) => ({ kind: 'walk' as const, state, to: `s-${to}` })
const deal = (id: string) => (state: SoloState) => ({ kind: 'deal' as const, state, deal: id })
const having =
  (...ids: string[]) =>
  (state: SoloState): SoloState => ({ ...state, clues: [...state.clues, ...ids] })

describe('things that change hands', () => {
  test('a shop shows its prices, takes the money once, and stays quiet about it afterwards', async () => {
    const shop = await at()
    if (shop.next.kind !== 'answer') throw new Error('no question')
    expect(shop.next.deals).toMatchObject([
      { id: 'buy-lamp', who: 'ป้าร้านชำ', price: { label: 'เงิน', amount: 3 }, canPay: true },
      { id: 'buy-gold', canPay: false },
    ])
    const bought = await play(deal('buy-lamp')(shop.state))
    expect(bought.state).toMatchObject({ bonds: { money: -9 }, clues: ['lamp'] })
    expect(bought.passed).toMatchObject({ got: { name: 'ไฟม่วง', tool: { kind: 'uv' } } })
    expect(bought.beats[0]).toMatchObject({ who: 'aunt', say: 'ไม่รับคืนนะ' })
    expect(bought.items?.map(({ id }) => id)).toEqual(['lamp'])
    if (bought.next.kind !== 'answer') throw new Error('no question')
    expect(bought.next.deals?.map(({ id }) => id)).toEqual(['buy-gold'])
    await expect(play(deal('buy-lamp')(bought.state))).rejects.toThrow(InvalidSoloMoveError)
    await expect(play(deal('buy-gold')(bought.state))).rejects.toThrow(InvalidSoloMoveError)
  })

  test('what was given away can no longer be held up, but was still found', async () => {
    const hall = await at(walk('hall'))
    const swapped = await play(deal('get-key')(having('writing')(hall.state)))
    expect(swapped.passed).toMatchObject({ got: { id: 'key' }, gave: { id: 'writing' } })
    expect(swapped.state.clues).toEqual(expect.arrayContaining(['writing', 'key']))
    const seen: unknown[] = []
    const watch: Ask = async ({ shown }) => {
      seen.push(shown)
      return null
    }
    const say = { kind: 'say' as const, text: 'ลุงครับ ดูนี่หน่อย', show: 'writing' }
    await play({ ...say, state: having('writing')(hall.state) }, watch)
    await play({ ...say, state: swapped.state }, watch)
    expect(seen).toEqual([{ name: 'รอยเขียนลับ', note: 'ดาดฟ้า ตีสอง' }, undefined])
  })

  test('somebody hands over what they were talked into, and only that', async () => {
    const hall = await at(walk('hall'))
    const offers: unknown[] = []
    const says =
      (reaction: Partial<SoloReaction>): Ask =>
      async ({ couldGive }) => {
        offers.push(couldGive)
        return { sway: 0, line: 'เอ้า เอาไป', ...reaction }
      }
    const say = { kind: 'say' as const, state: hall.state, text: 'ลุง ขอกาแฟสักแก้วได้ไหม' }
    const given = await play(say, says({ deal: 0 }))
    expect(offers[0]).toEqual([{ youGive: 'กาแฟ' }])
    expect(given.state.clues).toEqual(['coffee'])
    expect(given.passed).toMatchObject({ got: { id: 'coffee' } })
    expect(given.beats.at(-1)).toMatchObject({ who: 'guard', say: 'เอ้า เอาไป' })
    expect(given.next).toMatchObject({ kind: 'answer', say: { talk: { left: 2 } } })

    const refused = await play(say, says({}))
    expect(refused.state.clues).toEqual([])
    expect((await play(say, says({ deal: 7 }))).state.clues).toEqual([])
    await expect(play(deal('get-coffee')(hall.state))).rejects.toThrow(InvalidSoloMoveError)
    // Nobody answers for the character, so a proper try is enough.
    expect((await play(say)).state.clues).toEqual(['coffee'])
  })
})

describe('walking around', () => {
  test('the map shows what is open, and a place one knows is not told again', async () => {
    const shop = await at()
    if (shop.next.kind !== 'answer') throw new Error('no question')
    expect(shop.next.map).toMatchObject([
      { to: 's-shop', isHere: true },
      { to: 's-hall', isHere: false, isOpen: true, isNew: true },
      { to: 's-roof', isOpen: false },
    ])
    await expect(play(walk('roof')(shop.state))).rejects.toThrow(InvalidSoloMoveError)
    const back = await at(walk('hall'), walk('shop'))
    expect(back.beats.map(({ say }) => say)).toEqual(['จะเอาอะไร'])
    expect(back.beats[0]?.place.name).toBe('ร้านชำ')
    const again = await play(walk('hall')(back.state))
    expect(JSON.stringify(again.beats)).not.toContain('หาว')
    expect((await play(walk('roof')(having('key')(shop.state)))).beats[0]?.say).toBe('ลมแรง')
  })
})

describe('checking a story with things in it', () => {
  test('playing it at random uses tools and deals, so every ending can be proven', () => {
    expect(findStoryProblems(story)).toEqual([])
    expect(unreachedEndings(story)).toEqual([])
    expect(playTest(story, 300).endings.every(({ share }) => share > 0)).toBe(true)
  })

  test('what nobody ever hands over is a problem, and so is a deal about nothing', () => {
    const codes = (changed: CreatedStory) => findStoryProblems(changed).map(({ code }) => code)
    const lonely = { id: 'gem', name: 'เพชร', asset: 'prop.diamond-pink' }
    expect(codes({ ...story, items: [...(story.items ?? []), lonely] })).toEqual([
      'nothing-to-find',
    ])
    expect(codes({ ...story, items: story.items?.slice(1) })).toContain('unknown-name')
  })

  test('taking a tool or a thing away leaves nothing pointing at it', () => {
    const without = removeThing('wall')(removeItem('lamp')(story))
    expect(JSON.stringify([without.scenes, without.items])).not.toMatch(/"lamp"|"wall"/)
    expect(findStoryProblems(without).map(({ at: where }) => where)).toEqual(['writing'])
  })
})

describe('the same through the tools an AI uses', () => {
  const limits = { hasPicture: () => true }
  const run = (from: CreatedStory, name: string, input: object) =>
    runStoryTool(from, name, input, limits)

  test('an item has to exist before somebody can give it', () => {
    const gift = { scene: 'shop', deals: [{ id: 'gift', who: 'aunt', gives: 'fan' }] }
    expect(run(story, 'set_deals', gift)).toMatchObject({ ok: false, why: /put_item/ })
    const made = run(story, 'put_item', { id: 'fan', name: 'พัดลม', asset: 'prop.flask' })
    if (!made.ok) throw new Error(made.why)
    expect(made.change).toEqual({ part: 'item', id: 'fan', did: 'added', name: 'พัดลม' })
    const given = run(made.story, 'set_deals', gift)
    if (!given.ok) throw new Error(given.why)
    expect(given.story.scenes[0]?.deals).toEqual(gift.deals)
    const { deals: _, things: __, ...words } = given.story.scenes[0] ?? { things: [] }
    const rewritten = run(given.story, 'put_scene', { scene: { ...words, name: 'ใหม่' } })
    expect(rewritten.ok && rewritten.story.scenes[0]?.deals).toEqual(gift.deals)
  })

  test('only places that ask something can be on the map', () => {
    const runsOn = {
      ...story,
      scenes: story.scenes.map((scene) =>
        scene.id === 'roof' ? { ...scene, after: { kind: 'go' as const, next: 'finish' } } : scene,
      ),
    }
    expect(run(runsOn, 'set_map', { places: [{ scene: 'roof' }] })).toMatchObject({ ok: false })
    expect(run(story, 'set_map', { places: [] })).toMatchObject({ ok: true })
  })
})

describe('staying in a place one walks around in', () => {
  test('an answer that leads back here is heard without hearing the opening again', async () => {
    const hall = await at(walk('hall'))
    expect(hall.beats.at(-1)?.say).toBe('หาว')
    let turn = hall
    for (let round = 0; round < 5 && turn.state.nodeId === 'q-hall'; round++) {
      turn = await play({ kind: 'say', state: turn.state, text: 'อืม' })
      expect(turn.beats.map(({ say }) => say)).not.toContain('หาว')
    }
    expect(turn.beats.at(-1)?.place.name).toBe('โถง')
  })

  test('what was given away no longer lies there, but nothing else goes missing', async () => {
    const hall = await at(walk('hall'))
    const given = await play(deal('get-key')(having('writing')(hall.state)))
    expect(given.beats.at(-1)?.place.things?.map(({ id }) => id)).toEqual(['wall'])
    const gone = { ...given.state, flags: [...given.state.flags, 'g-wall'].sort() }
    const back = await play(walk('shop')(gone))
    const again = await play(walk('hall')(back.state))
    expect(again.beats.at(-1)?.place.things ?? []).toEqual([])
    expect(again.beats.at(-1)?.say).toBe('คุยกับลุง')
  })
})

test('a door that waits for something in this place says so, before anyone has found it', async () => {
  const hall = await at((state) => walk('hall')(having('lamp')(state)))
  if (hall.next.kind !== 'answer') throw new Error('no question')
  expect(hall.next.deals?.[0]).toMatchObject({ id: 'get-key', canPay: false, missing: ['writing'] })
  expect(hall.next.map?.find(({ to }) => to === 's-roof')).toMatchObject({ isOpen: false })
  expect(hall.next.map?.find(({ to }) => to === 's-roof')).not.toHaveProperty('missing')
})
