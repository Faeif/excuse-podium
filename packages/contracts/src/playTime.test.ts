import { expect, test } from 'vitest'
import { CreatedStory, coverOf } from './createdStory.ts'
import { compileCreatedStory } from './createdStoryPlay.ts'
import { ownPicturesIn } from './library.ts'
import { playMinutes } from './playTime.ts'
import { runStoryTool } from './storyTools.ts'

const line = (say: string) => ({ who: 'mom', say })
const story = (says: string[]) =>
  CreatedStory.parse({
    locale: 'th',
    title: 'เค้ก',
    tagline: 'ใครกิน',
    cast: [
      { id: 'mom', name: 'แม่', portrait: 'avatar.f2-cafe', about: 'ดุ' },
      { id: 'cat', name: 'แมว', portrait: 'avatar.x1-cat', about: 'หิว' },
    ],
    meters: [],
    scenes: [
      {
        id: 'kitchen',
        name: 'ครัว',
        backdrop: 'backdrop.dorm-kitchen',
        lines: says.map(line),
        after: {
          kind: 'ask',
          prompt: 'ว่าไง',
          options: [
            { id: 'again', label: 'อะไรนะ', next: 'kitchen' },
            { id: 'cat', label: 'แมวกิน', next: 'finish' },
          ],
        },
      },
    ],
    endings: [{ id: 'end', title: 'รอด', text: 'จบ', tone: 'good' }],
  })

test('longer talk takes longer, what is only done takes no time, and going in circles ends', () => {
  const letters = 'ก'.repeat(300)
  const short = playMinutes(compileCreatedStory(story(['ใครกิน'])))
  const long = playMinutes(compileCreatedStory(story(Array.from({ length: 6 }, () => letters))))
  const acted = playMinutes(compileCreatedStory(story([`(${letters})`])))
  expect(short).toBeGreaterThanOrEqual(1)
  expect(long).toBeGreaterThan(short)
  expect(acted).toBe(short)
})

const anyPicture = { hasPicture: (id: string) => id !== 'backdrop.nowhere' }
const set = (cover: object) => runStoryTool(story(['ใครกิน']), 'set_story', { cover }, anyPicture)

test('a cover shows who and where its creator chose, and the first scene otherwise', () => {
  const plain = story(['ใครกิน'])
  const first = { backdrop: 'backdrop.dorm-kitchen', portrait: 'avatar.f2-cafe', pose: 'neutral' }
  expect(coverOf(plain)).toEqual(first)
  const changed = set({ who: 'cat', pose: 'shocked-rage', backdrop: 'backdrop.temple-fair' })
  expect(changed.ok && coverOf(changed.story)).toEqual({
    backdrop: 'backdrop.temple-fair',
    portrait: 'avatar.x1-cat',
    pose: 'shocked-rage',
  })
  // Whoever is on the cover can leave the story.
  expect(coverOf({ ...plain, cover: { who: 'gone' } })).toEqual(first)
})

test('a cover needs somebody of the story and a picture that exists', () => {
  expect(set({ who: 'nobody' })).toMatchObject({ ok: false })
  expect(set({ backdrop: 'backdrop.nowhere' })).toMatchObject({ ok: false })
})

test('an own picture on the cover is checked and let out like the others', () => {
  const hex = 'a'.repeat(32)
  const cover = { backdrop: `own.${hex}` }
  expect(ownPicturesIn({ ...story(['ใครกิน']), cover })).toHaveLength(1)
})

test('a clip goes into a line and out again, and leaves the rest of the line alone', () => {
  const clip = `clip.${'b'.repeat(32)}`
  const at = { part: 'scene', id: 'kitchen', line: 0 }
  const start = story(['ใครกิน'])
  const shown = runStoryTool(start, 'show_clip', { ...at, clip }, anyPicture)
  if (!shown.ok) throw new Error(shown.why)
  expect(shown.story.scenes[0]?.lines[0]).toEqual({ ...line('ใครกิน'), stage: { clip } })
  const gone = runStoryTool(shown.story, 'show_clip', at, anyPicture)
  expect(gone.ok && gone.story).toEqual(start)
  const missing = runStoryTool(start, 'show_clip', { ...at, clip }, { hasPicture: () => false })
  expect(missing).toMatchObject({ ok: false })
})

test('things still lie there when somebody comes back, unless the scene has its own', () => {
  const { scenes, ...rest } = story(['ใครกิน'])
  const [kitchen] = scenes
  if (!kitchen) throw new Error('no scene')
  const fork = { id: 'fork', name: 'ส้อม', asset: 'prop.fork', x: 50, y: 80, size: 5, note: 'ครีม' }
  const again = { ...kitchen, id: 'again', after: { kind: 'go' as const, next: 'finish' } }
  const thingsOn = (last: object) =>
    compileCreatedStory({
      ...rest,
      scenes: [
        { ...kitchen, things: [fork] },
        { ...again, ...last },
      ],
    }).places.find(({ id }) => id === 's-again')?.things
  expect(thingsOn({})).toEqual([fork])
  expect(thingsOn({ things: [] })).toEqual([])
  expect(thingsOn({ backdrop: 'backdrop.temple-fair' })).toBeUndefined()
})
