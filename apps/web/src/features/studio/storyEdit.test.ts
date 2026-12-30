import { CreatedStory, FINISH, findStoryProblems, unreachedEndings } from '@ep/contracts'
import {
  addCast,
  addEnding,
  addMeter,
  addOption,
  addSceneAfter,
  blankStory,
  copyScene,
  type Edit,
  pasteLines,
  patchCast,
  patchEnding,
  patchOption,
  patchScene,
  removeCast,
  removeEnding,
  removeLines,
  removeMeter,
  removeOption,
  removeScene,
  setAsks,
  setEndings,
  setPrompt,
  setSay,
  stageLines,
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
      patchScene('scene-1', { lines: [{ who: blank.cast[0]?.id, say: 'ใครกินเค้ก' }] }),
      setAsks('scene-1', true, 'ตอบ'),
      setSay('scene-1', {
        to: 'cast-1',
        believed: { next: FINISH, reply: { who: blank.cast[0]?.id, say: 'ก็ได้' } },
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

describe('several lines at once', () => {
  const says = (...all: string[]) =>
    patchScene('scene-1', { lines: all.map((say) => ({ who: blank.cast[0]?.id, say })) })
  const said = (story: CreatedStory) => scene(story, 'scene-1')?.lines.map(({ say }) => say)
  const who = blank.cast[0]?.id as string

  test('copies go behind the chosen line, as many as fit', () => {
    const copied = Array.from({ length: 16 }, (_, i) => ({ say: `${i}` }))
    const story = edit(says('ก', 'ข'), pasteLines('scene', 'scene-1', 0, copied))
    expect(said(story)).toEqual([
      'ก',
      '0',
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
      '8',
      '9',
      '10',
      '11',
      '12',
      '13',
      'ข',
    ])
    expect(
      edit(says('ก'), pasteLines('ending', 'ending-1', -1, copied)).endings[0]?.lines,
    ).toHaveLength(16)
  })

  test('a line from another story leaves its strangers behind', () => {
    const key = { at: 0, x: 0, y: 0, size: 100, tilt: 0 }
    const moves = [who, 'stranger'].map((id) => ({ who: id, keys: [key] }))
    const lines = [
      { who: 'stranger', say: 'ใคร', pose: 'roast-laugh' as const, stage: { moves } },
      { who: 'you', say: 'ฉันเอง' },
    ]
    const pasted = scene(edit(pasteLines('scene', 'scene-1', 0, lines)), 'scene-1')?.lines.slice(1)
    expect(pasted).toEqual([
      { say: 'ใคร', stage: { moves: [{ who, keys: [key] }] } },
      { who: 'you', say: 'ฉันเอง' },
    ])
  })

  test('taking every line leaves an empty one in a scene', () => {
    expect(said(edit(says('ก', 'ข', 'ค'), removeLines('scene', 'scene-1', [0, 2])))).toEqual(['ข'])
    expect(said(edit(says('ก', 'ข'), removeLines('scene', 'scene-1', [0, 1])))).toEqual([''])
  })

  test('one direction can be put on many lines, and taken off again', () => {
    const stage = { mood: 'night' as const }
    const night = edit(says('ก', 'ข', 'ค'), stageLines('scene', 'scene-1', [0, 2], stage))
    expect(scene(night, 'scene-1')?.lines.map((line) => line.stage)).toEqual([
      stage,
      undefined,
      stage,
    ])
  })
})

describe('a scene once more', () => {
  test('a scene that runs on is followed by its copy', () => {
    const story = edit(patchScene('scene-1', { name: 'ครัว' }), copyScene('scene-1', 'scene-2'))
    expect(story.scenes.map(({ name, after }) => [name, after])).toEqual([
      ['ครัว', { kind: 'go', next: 'scene-2' }],
      ['ครัว', { kind: 'go', next: FINISH }],
    ])
  })

  test('the answers of a copied question are its own', () => {
    const story = CreatedStory.parse(copyScene('scene-1', 'scene-9')(branching))
    const ids = story.scenes.flatMap(({ after }) =>
      after.kind === 'ask' ? after.options.map(({ id }) => id) : [],
    )
    expect(new Set(ids).size).toBe(4)
    expect(scene(story, 'scene-1')).toEqual(scene(branching, 'scene-1'))
  })
})
