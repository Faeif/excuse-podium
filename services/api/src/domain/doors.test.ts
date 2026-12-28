import { CreatedStory, findStoryProblems, type StoryThing } from '@ep/contracts'
import { blankStory, removeItem, removeScene } from '@ep/contracts/story-edit'
import { createdSoloStory, loadSoloRules } from '@ep/scenarios'
import { describe, expect, test } from 'vitest'
import { InvalidSoloMoveError, playSoloTurn } from './soloPlay.ts'

const at = { x: 50, y: 80, size: 40 }
const door: StoryThing = {
  id: 'door',
  name: 'ประตู',
  asset: 'prop.door-ajar',
  ...at,
  door: { to: 'roof', with: 'key', hint: 'ล็อกอยู่' },
}
const lamp: StoryThing = {
  id: 'lamp',
  name: 'โคมไฟ',
  asset: 'prop.lantern',
  ...at,
  turnsOn: { lights: true, sound: 'static' },
}
const drawer: StoryThing = {
  id: 'drawer',
  name: 'ลิ้นชัก',
  asset: 'prop.desk',
  ...at,
  hidden: { gives: 'key' },
}
/** A room without answers: the only way on is the door. */
function lockedRoom(things: StoryThing[], extra: object = {}) {
  const blank = blankStory('th', { scene: 'ห้อง', lead: 'แม่', meter: 'ความเชื่อ' })
  const [first] = blank.scenes
  if (!first) throw new Error('no scene')
  return CreatedStory.parse({
    ...blank,
    title: 'ห้องล็อก',
    tagline: 'หาทางออก',
    cast: blank.cast.map((member) => ({ ...member, about: 'ขี้ห่วง' })),
    items: [{ id: 'key', name: 'กุญแจ', asset: 'prop.old-key' }],
    scenes: [
      {
        ...first,
        id: 'room',
        lines: [{ say: 'ประตูปิดดังปัง' }],
        things,
        after: { kind: 'ask', prompt: 'จะออกไปยังไง', options: [] },
      },
      {
        ...first,
        id: 'roof',
        lines: [{ say: 'ลมเย็นบนดาดฟ้า' }],
        after: { kind: 'go', next: 'finish' },
      },
    ],
    endings: [{ id: 'out', title: 'รอดแล้ว', text: 'ออกมาได้', tone: 'good' }],
    ...extra,
  })
}
const codes = (story: CreatedStory) =>
  findStoryProblems(story)
    .filter(({ at }) => at !== 'story')
    .map(({ code }) => code)
const play = (story: CreatedStory, move: Parameters<typeof playSoloTurn>[1]) =>
  playSoloTurn(createdSoloStory(story), move, loadSoloRules(), async () => null)

describe('doors', () => {
  test('a locked door leads on once the key is in the bag', async () => {
    const story = lockedRoom([door, drawer])
    expect(codes(story)).toEqual([])
    const { state } = await play(story, { kind: 'start', past: [] })
    await expect(play(story, { kind: 'door', state, thing: 'door' })).rejects.toThrow(
      InvalidSoloMoveError,
    )
    const withKey = { ...state, clues: ['key'] }
    const through = await play(story, { kind: 'door', state: withKey, thing: 'door' })
    expect(through.beats.map(({ say }) => say)).toContain('ลมเย็นบนดาดฟ้า')
    expect(through.next).toMatchObject({ kind: 'ending', title: 'รอดแล้ว' })
    const spent = { ...withKey, flags: ['g-key'] }
    await expect(play(story, { kind: 'door', state: spent, thing: 'door' })).rejects.toThrow()
  })

  test('a door is no place on the map', async () => {
    const { next } = await play(lockedRoom([door, drawer]), { kind: 'start', past: [] })
    expect(next).not.toHaveProperty('map')
  })

  test('a door to nowhere and a lock without a key are reported', () => {
    const lost = { ...door, door: { to: 'cellar' } }
    expect(codes(lockedRoom([lost, drawer]))).toContain('missing-target')
    const keyless = { ...door, door: { to: 'roof', with: 'sword' } }
    expect(codes(lockedRoom([keyless, drawer]))).toContain('unknown-name')
  })

  test('taking away the key or the room behind it leaves no broken door', () => {
    const story = lockedRoom([door, drawer])
    const things = (changed: CreatedStory) => changed.scenes[0]?.things?.[0]?.door
    expect(things(removeItem('key')(story))).toEqual({ to: 'roof', hint: 'ล็อกอยู่' })
    expect(things(removeScene('roof')(story))).toBeUndefined()
  })
})

describe('dark places', () => {
  const dark = (things: StoryThing[]) => {
    const story = lockedRoom([door, drawer, ...things])
    return { ...story, scenes: story.scenes.map((s, i) => (i === 0 ? { ...s, dark: true } : s)) }
  }
  test('need some light somewhere in the story', () => {
    expect(codes(CreatedStory.parse(dark([])))).toContain('no-light')
    expect(codes(CreatedStory.parse(dark([lamp])))).not.toContain('no-light')
  })
  test('the player is told that it is dark', async () => {
    const { beats } = await play(CreatedStory.parse(dark([lamp])), { kind: 'start', past: [] })
    expect(beats[0]?.place.dark).toBe(true)
  })
})

test('somebody can be called for help', async () => {
  const story = lockedRoom([{ ...door, tip: 'ลองดูลิ้นชักสิ' }, drawer])
  const [who] = story.cast
  const { helper } = await play({ ...story, helper: who?.id }, { kind: 'start', past: [] })
  expect(helper).toBe(who?.id)
  expect(findStoryProblems({ ...story, helper: 'nobody' })).toContainEqual({
    code: 'unknown-name',
    at: 'story',
  })
})
