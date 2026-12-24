import { CreatedStory, FINISH, findStoryProblems, unreachedEndings } from '@ep/contracts'
import {
  addCast,
  addEnding,
  addMeter,
  addOption,
  addSceneAfter,
  blankStory,
  type Edit,
  patchCast,
  patchEnding,
  patchOption,
  patchScene,
  removeCast,
  removeEnding,
  removeMeter,
  removeOption,
  removeScene,
  setAsks,
  setEndings,
  setPrompt,
  setSay,
} from '@ep/contracts/story-edit'
import { describe, expect, test } from 'vitest'
import { mapStory } from './storyMap.ts'

const blank = blankStory('th', { scene: 'ฉากแรก', lead: 'แม่', meter: 'ความเชื่อใจ' })
const edit = (...edits: Edit[]) =>
  CreatedStory.parse(edits.reduce((story, change) => change(story), blank))
const scene = (story: CreatedStory, id: string) => story.scenes.find((other) => other.id === id)

const branching = edit(
  setAsks('scene-1', true, 'จะตอบว่าอะไร'),
  addSceneAfter('scene-1', 'scene-2', 'ห้องครัว'),
  patchOption('scene-1', 'option-1', { label: 'แมวทำ', next: 'scene-2', change: { 'meter-1': 3 } }),
  patchOption('scene-1', 'option-1-b', { label: 'ขอโทษ' }),
)

describe('writing a story', () => {
  test('a new one only misses its texts', () => {
    expect(CreatedStory.safeParse(blank).success).toBe(true)
    expect(new Set(findStoryProblems(blank).map(({ code }) => code))).toEqual(
      new Set(['empty-text']),
    )
  })

  test('a new scene joins the way through', () => {
    const story = edit(
      addSceneAfter('scene-1', 'scene-2', 'สอง'),
      addSceneAfter('scene-1', 'scene-3', 'แทรก'),
    )
    expect(story.scenes.map(({ id }) => id)).toEqual(['scene-1', 'scene-3', 'scene-2'])
    expect(scene(story, 'scene-1')?.after).toEqual({ kind: 'go', next: 'scene-3' })
    expect(scene(story, 'scene-3')?.after).toEqual({ kind: 'go', next: 'scene-2' })
  })

  test('removing a scene closes the gap and keeps the last one', () => {
    const story = removeScene('scene-2')(branching)
    expect(scene(story, 'scene-1')?.after).toMatchObject({
      options: [{ next: FINISH }, { next: FINISH }],
    })
    expect(removeScene('scene-1')(story)).toBe(story)
  })

  test('removing an answer also removes it from what endings ask for', () => {
    const asked = patchEnding('ending-1', { when: { meters: [], picked: ['option-1'] } })(branching)
    for (const gone of [
      removeOption('scene-1', 'option-1')(asked),
      setAsks('scene-1', false, '')(asked),
    ]) {
      expect(gone.endings[0]?.when?.picked).toEqual([])
    }
  })

  test('answers keep separate names', () => {
    const story = addOption('scene-1')(addOption('scene-1')(branching))
    const codes = findStoryProblems(CreatedStory.parse(story)).map(({ code }) => code)
    expect(codes).not.toContain('same-name')
  })

  test('removing a character leaves their lines to the narrator', () => {
    const story = edit(
      addCast('avatar.x1-cat', 'ส้ม'),
      patchScene('scene-1', { lines: [{ who: 'cast-1', say: 'ใครกินเค้ก' }] }),
      setAsks('scene-1', true, 'ตอบ'),
      setSay('scene-1', {
        to: 'cast-1',
        believed: { next: FINISH, reply: { who: 'cast-1', say: 'ก็ได้' } },
        doubted: { next: FINISH },
      }),
      removeCast('cast-1'),
    )
    expect(scene(story, 'scene-1')?.lines).toEqual([{ say: 'ใครกินเค้ก' }])
    expect(scene(story, 'scene-1')?.after).toMatchObject({
      say: { to: 'cast-2', believed: { reply: { say: 'ก็ได้' } } },
    })
    expect(removeCast('cast-2')(story)).toBe(story)
  })

  test('removing a meter leaves nothing that still counts on it', () => {
    const story = CreatedStory.parse(removeMeter('meter-1')(branching))
    expect(findStoryProblems(story).map(({ code }) => code)).not.toContain('unknown-name')
  })

  test('there is always an ending for everyone', () => {
    const story = edit(addMeter('ความสงสัย'), addEnding, addEnding)
    const turned = setEndings([...story.endings].reverse())(story)
    expect(turned.endings.at(-1)?.when).toBeUndefined()
    const left = story.endings.reduce((rest, { id }) => removeEnding(id)(rest), story)
    expect(left.endings).toHaveLength(1)
    expect(left.endings[0]?.when).toBeUndefined()
  })

  test('a filled-in story has no problems left, and one good answer reaches the good ending', () => {
    const story = edit(
      (draft) => ({ ...draft, title: 'เค้กของแม่', tagline: 'ใครกิน' }),
      patchCast('cast-1', { about: 'ดุแต่ใจดี' }),
      patchScene('scene-1', { lines: [{ say: 'เค้กหาย' }] }),
      setAsks('scene-1', true, ''),
      setPrompt('scene-1', 'ตอบ'),
      patchOption('scene-1', 'option-1', { label: 'แมว', change: { 'meter-1': 3 } }),
      patchOption('scene-1', 'option-1-b', { label: 'ขอโทษ' }),
      patchEnding('ending-1', { title: 'รอด', text: 'แม่ยิ้ม' }),
      patchEnding('ending-2', { title: 'โดน', text: 'ล้างจาน' }),
    )
    expect(findStoryProblems(story)).toEqual([])
    expect(unreachedEndings(story)).toEqual([])
  })
})

describe('drawing the story', () => {
  test('every scene stands to the right of what leads to it, and endings come last', () => {
    const { nodes, edges, columns } = mapStory(branching)
    const column = (id: string) => nodes.find((node) => node.id === id)?.column
    expect([column('scene-1'), column('scene-2'), column(FINISH)]).toEqual([0, 1, 2])
    expect(columns).toBe(3)
    expect(edges).toContainEqual({ from: 'scene-1', to: 'scene-2' })
  })

  test('scenes in one column never overlap, even one that nothing leads to', () => {
    const lost = { ...branching.scenes[0], id: 'lost' } as CreatedStory['scenes'][number]
    const { nodes } = mapStory({ ...branching, scenes: [...branching.scenes, lost] })
    const spots = nodes.map(({ column, row }) => `${column}:${row}`)
    expect(new Set(spots).size).toBe(spots.length)
  })
})
