import { describe, expect, test } from 'vitest'
import { z } from 'zod'
import { CreatedStory } from './createdStory.ts'
import { findStoryProblems } from './createdStoryCheck.ts'
import {
  blankStory,
  nextPartOf,
  setEndings,
  stageLine,
  withoutPicturesOfOthers,
} from './storyEdit.ts'
import { runStoryTool, STORY_TOOLS } from './storyTools.ts'

const story = blankStory('th', { scene: 'ครัว', lead: 'แม่', meter: 'ความเชื่อ' })
const limits = { hasPicture: (id: string) => id.startsWith('backdrop.') || id.startsWith('cast.') }
const lastOf = <T>(list: readonly T[]) => list.at(-1) as T
const scene = (id: string, backdrop = 'backdrop.dorm-kitchen') => ({
  id,
  name: 'ห้องครัว',
  backdrop,
  lines: [{ say: 'เค้กหาย' }],
  after: { kind: 'go', next: 'finish' },
})

describe('story tools', () => {
  test('a scene is added behind another one, and replaced under the same id', () => {
    const added = runStoryTool(story, 'put_scene', { scene: scene('two') }, limits)
    if (!added.ok) throw new Error(added.why)
    expect(added.change).toEqual({ part: 'scene', id: 'two', did: 'added', name: 'ห้องครัว' })
    const between = runStoryTool(
      added.story,
      'put_scene',
      { scene: scene('between'), after: 'scene-1' },
      limits,
    )
    if (!between.ok) throw new Error(between.why)
    expect(between.story.scenes.map(({ id }) => id)).toEqual(['scene-1', 'between', 'two'])
    const again = runStoryTool(between.story, 'put_scene', { scene: scene('two') }, limits)
    expect(again).toMatchObject({ ok: true, change: { did: 'changed' } })
  })

  test('a new thing does what its picture is for, unless it was told otherwise', () => {
    const lamp = { size: 14, turnsOn: { lights: true as const } }
    const known = { hasPicture: () => true, jobOf: () => lamp }
    const thing = { id: 'lamp', name: 'โคมไฟ', asset: 'prop.desk-lamp', x: 40, y: 80, size: 20 }
    const put = (from: typeof story, change: object = {}) => {
      const input = { scene: 'scene-1', thing: { ...thing, ...change } }
      const done = runStoryTool(from, 'put_thing', input, known)
      if (!done.ok) throw new Error(done.why)
      return done.story
    }
    const placed = put(story)
    expect(placed.scenes[0]?.things).toEqual([{ ...thing, turnsOn: { lights: true } }])
    expect(put(story, { turnsOn: {} }).scenes[0]?.things?.[0]?.turnsOn).toEqual({})
    expect(put(placed, { x: 10 }).scenes[0]?.things?.[0]).not.toHaveProperty('turnsOn')
  })

  test('a clip stays where its creator put it, and is not lent to others', () => {
    const id = '3f0c6f0e-7a51-4b7c-9d52-0e6a1b2c3d4e'
    const clip = 'clip.3f0c6f0e7a514b7c9d520e6a1b2c3d4e'
    const filmed = stageLine('scene', 'scene-1', 0, { clip })(story)
    const line = { part: 'scene', id: 'scene-1', line: 0 }
    const directed = runStoryTool(
      filmed,
      'direct_line',
      { ...line, stage: { card: 'ตีสอง' } },
      limits,
    )
    if (!directed.ok) throw new Error(directed.why)
    expect(directed.story.scenes[0]?.lines[0]?.stage).toEqual({ card: 'ตีสอง', clip })
    expect(runStoryTool(story, 'direct_line', { ...line, stage: { clip } }, limits).ok).toBe(false)
    expect(withoutPicturesOfOthers(filmed, [id]).scenes[0]?.lines[0]?.stage).toEqual({ clip })
    expect(withoutPicturesOfOthers(filmed, []).scenes[0]?.lines[0]?.stage).toEqual({})
  })

  test('an ending that would hide the others is refused, with a way out', () => {
    const { when: _, ...open } = { ...story.endings[1], id: 'ending-9' }
    expect(runStoryTool(story, 'put_ending', open, limits)).toEqual({
      ok: false,
      why: expect.stringContaining('replace "ending-2" instead'),
    })
    const picky = { ...open, when: { meters: [{ id: 'meter-1', min: 1 }] } }
    expect(runStoryTool(story, 'put_ending', picky, limits)).toMatchObject({ ok: true })
  })

  test('the last ending always stays open for everyone', () => {
    const last = { ...story.endings[1], when: { meters: [{ id: 'meter-1', min: 1 }] } }
    const result = runStoryTool(story, 'put_ending', last, limits)
    if (!result.ok) throw new Error(result.why)
    expect(result.story.endings.at(-1)?.when).toBeUndefined()
  })

  test('an effect is written, played by a line, and leaves no trace when removed', () => {
    const effect = { id: 'glass', name: 'กระจกแตก', code: 'function draw() {}' }
    const line = { part: 'scene', id: 'scene-1', line: 0, stage: { own: [{ id: 'glass' }] } }
    const early = runStoryTool(story, 'direct_line', line, limits)
    expect(early).toEqual({ ok: false, why: expect.stringContaining('put_effect first') })
    const codeError = (code: string) => (code.includes('draw') ? undefined : 'needs draw')
    const bad = runStoryTool(
      story,
      'put_effect',
      { ...effect, code: '1' },
      { ...limits, codeError },
    )
    expect(bad).toEqual({ ok: false, why: 'needs draw' })

    const written = runStoryTool(story, 'put_effect', effect, { ...limits, codeError })
    if (!written.ok) throw new Error(written.why)
    expect(written.change).toEqual({
      part: 'effect',
      id: 'glass',
      did: 'added',
      name: 'กระจกแตก',
      code: effect.code,
    })
    const played = runStoryTool(written.story, 'direct_line', line, limits)
    if (!played.ok) throw new Error(played.why)
    expect(played.story.scenes[0]?.lines[0]?.stage).toEqual({ own: [{ id: 'glass' }] })
    const removed = runStoryTool(played.story, 'remove_effect', { id: 'glass' }, limits)
    if (!removed.ok) throw new Error(removed.why)
    expect(removed.story.effects).toEqual([])
    expect(removed.story.scenes[0]?.lines[0]).not.toHaveProperty('stage')
  })

  test('a voice somebody cloned is only given and taken by hand', () => {
    const own = `voice.${'a'.repeat(32)}`
    const [lead] = story.cast
    if (!lead) throw new Error('nobody is in the story')
    const voiceAfter = (before: string | undefined, voice: string | undefined) => {
      const cast = [{ ...lead, ...(before && { voice: before }) }]
      const input = { ...lead, ...(voice && { voice }) }
      const done = runStoryTool({ ...story, cast }, 'put_character', input, limits)
      if (!done.ok) throw new Error(done.why)
      return done.story.cast[0]?.voice
    }
    expect(voiceAfter(undefined, own)).toBeUndefined()
    expect(voiceAfter(own, undefined)).toBe(own)
    expect(voiceAfter(own, 'cast.classroom-r301.teacher.neutral')).toBe(own)
    expect(voiceAfter(undefined, 'character.detective')).toBe('character.detective')
    const lent = withoutPicturesOfOthers({ ...story, cast: [{ ...lead, voice: own }] }, [])
    expect(lent.cast[0]?.voice).toBeUndefined()
  })

  test('the next part keeps the people and opens after each ending of the part before', () => {
    const copy = { scene: 'เช้าวันใหม่', lead: 'แม่', meter: 'ความเชื่อ' }
    const endings = story.endings.map((one) => ({ ...one, title: `จบ ${one.id}` }))
    const first = { ...story, title: 'เค้กหาย', endings }
    const next = CreatedStory.parse(nextPartOf(first, 'cake', copy))
    expect(next.cast).toEqual(story.cast)
    expect(next.follows).toMatchObject({ story: 'cake', title: 'เค้กหาย', part: 2 })
    const after = next.follows?.openings.map(({ ending }) => ending)
    expect(after).toEqual([...story.endings.map(({ id }) => id), undefined])
    expect(nextPartOf(next, 'cake-2', copy).follows?.part).toBe(3)

    const [ending] = endings
    const openings = [
      { ending: ending?.id, lines: [{ who: story.cast[0]?.id, say: 'ไหนว่า {lie}' }] },
      { lines: [{ say: 'เช้าวันต่อมา' }] },
    ]
    const written = runStoryTool(next, 'set_openings', { openings }, limits)
    if (!written.ok) throw new Error(written.why)
    expect(written.story.follows?.openings[0]).toMatchObject({ title: ending?.title })
    expect(runStoryTool(story, 'set_openings', { openings }, limits).ok).toBe(false)
    const stranger = [{ lines: [{ who: 'nobody', say: 'หวัดดี' }] }]
    expect(runStoryTool(next, 'set_openings', { openings: stranger }, limits).ok).toBe(false)
  })

  test('old lies are asked by somebody in the story, and quoted only once they were told', () => {
    const lie = { id: 'late', who: 'lead', ask: 'เมื่อวานไปไหน', ideas: ['ช่วยแมว'], by: 'letter' }
    const [lead] = story.cast
    const lies = [{ ...lie, who: lead?.id }]
    expect(
      runStoryTool(story, 'set_old_lies', { lies: [{ ...lie, who: 'nobody' }] }, limits),
    ).toEqual({ ok: false, why: 'there is no character "nobody"' })
    const asked = runStoryTool(story, 'set_old_lies', { lies }, limits)
    if (!asked.ok) throw new Error(asked.why)
    const quoted = (from: typeof story) => ({
      ...from,
      endings: from.endings.map((ending) => ({ ...ending, text: 'ที่แท้ก็ {lie}' })),
    })
    const codes = (from: typeof story) => findStoryProblems(from).map(({ code }) => code)
    expect(codes(quoted(asked.story))).not.toContain('lie-not-told')
    expect(codes(quoted(story))).toContain('lie-not-told')
    const [first, ...others] = asked.story.scenes
    if (!first) throw new Error('no scene')
    const early = { ...first, lines: [{ say: 'ไหนว่า {lie}' }] }
    expect(codes({ ...asked.story, scenes: [early, ...others] })).toContain('lie-not-told')
    const opened = (ending?: string) => ({
      ...story,
      follows: {
        story: 'part-one',
        title: 'ตอนแรก',
        part: 2,
        openings: [
          { ...(ending && { ending, title: 'จบแบบหนึ่ง' }), lines: [{ say: 'ไหนว่า {lie}' }] },
        ],
      },
    })
    expect(codes(opened('caught'))).not.toContain('lie-not-told')
    expect(codes(opened())).toContain('lie-not-told')
    const none = runStoryTool(asked.story, 'set_old_lies', { lies: [] }, limits)
    expect(none.ok && none.story.oldLies).toBeUndefined()
  })

  test('refusals say why, and leave the story as it was', () => {
    const refused = (name: string, input: unknown, more = {}) => {
      const result = runStoryTool(story, name, input, { ...limits, ...more })
      return result.ok ? 'was allowed' : result.why
    }
    expect(refused('publish', {})).toContain('no tool')
    expect(refused('put_scene', { scene: { id: 'x' } })).toContain('scene.')
    expect(refused('put_scene', { scene: scene('x', 'photo.me') })).toContain('photo.me')
    expect(refused('remove_scene', { id: 'scene-1' })).toContain('at least one')
    expect(refused('remove_scene', { id: 'nowhere' })).toContain('nowhere')
    const only = { part: 'scene', id: 'scene-1' } as const
    expect(refused('set_story', { title: 'ใหม่' }, { only })).toContain('scene-1')
  })

  test('a line is staged, and stays so when its scene is rewritten around it', () => {
    const run = (from: typeof story, name: string, input: unknown) => {
      const result = runStoryTool(from, name, input, limits)
      if (!result.ok) throw new Error(result.why)
      return result.story
    }
    const stage = { effects: [{ id: 'lunge', at: 0.4, power: 'strong' }], music: 'tense' }
    const at = { part: 'scene', id: 'scene-1', line: 0 }
    const written = run(story, 'put_scene', { scene: scene('scene-1') })
    const staged = run(written, 'direct_line', { ...at, stage })
    expect(staged.scenes[0]?.lines[0]?.stage).toEqual(stage)

    const longer = { ...scene('scene-1'), lines: [{ say: 'เงียบกริบ' }, { say: 'เค้กหาย' }] }
    const rewritten = run(staged, 'put_scene', { scene: longer })
    expect(rewritten.scenes[0]?.lines.map((line) => line.stage)).toEqual([undefined, stage])
    expect(run(staged, 'direct_line', at).scenes[0]?.lines[0]).toEqual({ say: 'เค้กหาย' })
    expect(runStoryTool(staged, 'direct_line', { ...at, line: 5, stage }, limits)).toMatchObject({
      ok: false,
      why: expect.stringContaining('1 lines'),
    })
  })

  test('every tool can be described to an AI', () => {
    for (const { input } of Object.values(STORY_TOOLS))
      expect(z.toJSONSchema(input, { io: 'input' })).toMatchObject({ type: 'object' })
  })

  test('a thing is put into a scene, survives a rewrite of it, and leaves with what asked for it', () => {
    const note = { name: 'จดหมาย', note: 'ขอโทษนะ', asset: 'prop.letter' }
    const thing = { id: 'letter', x: 40, y: 80, size: 8, ...note }
    const pictures = { hasPicture: (id: string) => id !== 'prop.nothing' }
    const placed = runStoryTool(story, 'put_thing', { scene: 'scene-1', thing }, pictures)
    if (!placed.ok) throw new Error(placed.why)
    expect(placed.change).toEqual({ part: 'thing', id: 'letter', did: 'added', name: 'จดหมาย' })
    const rewritten = runStoryTool(placed.story, 'put_scene', { scene: scene('scene-1') }, pictures)
    if (!rewritten.ok) throw new Error(rewritten.why)
    expect(rewritten.story.scenes[0]?.things).toEqual([thing])

    const wanting = setEndings([
      { ...lastOf(story.endings), id: 'read', when: { meters: [], picked: [], found: ['letter'] } },
      lastOf(story.endings),
    ])(rewritten.story)
    const gone = runStoryTool(wanting, 'remove_thing', { id: 'letter' }, pictures)
    if (!gone.ok) throw new Error(gone.why)
    expect(gone.story.scenes[0]?.things).toBeUndefined()
    expect(gone.story.endings[0]?.when?.found).toBeUndefined()

    const nowhere = { scene: 'attic', thing }
    expect(runStoryTool(story, 'put_thing', nowhere, pictures)).toMatchObject({ ok: false })
    const undrawn = { scene: 'scene-1', thing: { ...thing, asset: 'prop.nothing' } }
    expect(runStoryTool(story, 'put_thing', undrawn, pictures)).toMatchObject({ ok: false })
  })
})
