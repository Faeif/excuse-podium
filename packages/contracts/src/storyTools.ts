import { z } from 'zod'
import {
  CreatedCastMember,
  CreatedEnding,
  CreatedMeter,
  CreatedScene,
  CreatedStory,
  StoryRules,
  StoryWords,
} from './createdStory.ts'
import { removeCast, removeEnding, removeMeter, removeScene, setEndings } from './storyEdit.ts'

export type StoryPart = 'story' | 'cast' | 'meter' | 'scene' | 'ending'
/** One item of a story: what a change touched, or the only thing it may touch. */
export interface StoryTarget {
  part: StoryPart
  id: string
}
export interface StoryChange extends StoryTarget {
  did: 'added' | 'changed' | 'removed'
  name: string
}

interface Tool<Input extends z.ZodType> {
  description: string
  input: Input
  target: (input: z.output<Input>) => StoryTarget
  run: (story: CreatedStory, input: z.output<Input>) => CreatedStory
}
const tool = <Input extends z.ZodType>(definition: Tool<Input>) => definition

const { shape } = CreatedStory
const ItemId = CreatedScene.shape.id
const byId = z.object({ id: ItemId }).strict()

/** Replaces the item with this id, or adds it behind `after` (at the end when that is not there). */
function put<T extends { id: string }>(list: readonly T[], item: T, after?: string): T[] {
  if (list.some(({ id }) => id === item.id))
    return list.map((old) => (old.id === item.id ? item : old))
  const index = after === undefined ? -1 : list.findIndex(({ id }) => id === after)
  return index < 0 ? [...list, item] : list.toSpliced(index + 1, 0, item)
}

/** Everything that can be done to a story from outside the studio's own panels. */
export const STORY_TOOLS = {
  set_story: tool({
    description:
      'Set the title, the tagline, the mission words (must: words that help an excuse, banned: words that hurt it) or the rules. Leave out what should stay.',
    input: z
      .object({
        title: shape.title.optional(),
        tagline: shape.tagline.optional(),
        words: StoryWords.optional(),
        rules: StoryRules.optional(),
      })
      .strict(),
    target: () => ({ part: 'story', id: 'story' }),
    run: (story, { title, tagline, words, rules }) => ({
      ...story,
      ...(title !== undefined && { title }),
      ...(tagline !== undefined && { tagline }),
      ...(words && { words }),
      ...(rules && { rules }),
    }),
  }),
  put_character: tool({
    description: 'Add a character, or replace the one with the same id.',
    input: CreatedCastMember,
    target: ({ id }) => ({ part: 'cast', id }),
    run: (story, member) => ({ ...story, cast: put(story.cast, member) }),
  }),
  remove_character: tool({
    description: 'Remove a character. The narrator reads their lines from then on.',
    input: byId,
    target: ({ id }) => ({ part: 'cast', id }),
    run: (story, { id }) => removeCast(id)(story),
  }),
  put_meter: tool({
    description: 'Add a meter, or replace the one with the same id.',
    input: CreatedMeter,
    target: ({ id }) => ({ part: 'meter', id }),
    run: (story, meter) => ({ ...story, meters: put(story.meters, meter) }),
  }),
  remove_meter: tool({
    description: 'Remove a meter and everything that depends on it.',
    input: byId,
    target: ({ id }) => ({ part: 'meter', id }),
    run: (story, { id }) => removeMeter(id)(story),
  }),
  put_scene: tool({
    description:
      'Add a scene, or replace the one with the same id. The first scene opens the story. A new scene goes behind `after`, or at the end.',
    input: z.object({ scene: CreatedScene, after: ItemId.optional() }).strict(),
    target: ({ scene }) => ({ part: 'scene', id: scene.id }),
    run: (story, { scene, after }) => ({ ...story, scenes: put(story.scenes, scene, after) }),
  }),
  remove_scene: tool({
    description: 'Remove a scene. What led to it leads on to where it led.',
    input: byId,
    target: ({ id }) => ({ part: 'scene', id }),
    run: (story, { id }) => removeScene(id)(story),
  }),
  put_ending: tool({
    description:
      'Add an ending, or replace the one with the same id. Endings are tried from first to last. The last one catches everyone, so its `when` is dropped. A new ending is tried before the others.',
    input: CreatedEnding,
    target: ({ id }) => ({ part: 'ending', id }),
    run: (story, ending) => {
      const isNew = story.endings.every(({ id }) => id !== ending.id)
      const endings = isNew ? [ending, ...story.endings] : put(story.endings, ending)
      return setEndings(endings)(story)
    },
  }),
  remove_ending: tool({
    description: 'Remove an ending. A story keeps at least one.',
    input: byId,
    target: ({ id }) => ({ part: 'ending', id }),
    run: (story, { id }) => removeEnding(id)(story),
  }),
} as const
export type StoryToolName = keyof typeof STORY_TOOLS

const isToolName = (name: string): name is StoryToolName => Object.hasOwn(STORY_TOOLS, name)

const itemsOf = (story: CreatedStory, part: StoryPart): { id: string; name: string }[] => {
  if (part === 'cast') return story.cast
  if (part === 'meter') return story.meters.map(({ id, label }) => ({ id, name: label }))
  if (part === 'scene') return story.scenes
  if (part === 'ending') return story.endings.map(({ id, title }) => ({ id, name: title }))
  return [{ id: 'story', name: story.title }]
}

export interface StoryToolLimits {
  /** Whether a picture exists. Stories may only use pictures that do. */
  hasPicture: (id: string) => boolean
  /** Nothing but this item may change. */
  only?: StoryTarget | undefined
}
type ToolResult =
  { ok: true; story: CreatedStory; change: StoryChange } | { ok: false; why: string }

const no = (why: string): ToolResult => ({ ok: false, why })
const whatIsWrong = ({ issues }: z.ZodError) =>
  issues
    .slice(0, 5)
    .map(({ path, message }) => `${path.join('.') || 'input'}: ${message}`)
    .join('; ')

function pictureOf(story: CreatedStory, { part, id }: StoryTarget): string | undefined {
  if (part === 'cast') return story.cast.find((it) => it.id === id)?.portrait
  if (part === 'scene') return story.scenes.find((it) => it.id === id)?.backdrop
  if (part === 'ending') return story.endings.find((it) => it.id === id)?.backdrop
  return undefined
}

/** Runs one tool. A refusal says what to do differently, for whoever called it. */
export function runStoryTool(
  story: CreatedStory,
  name: string,
  rawInput: unknown,
  limits: StoryToolLimits,
): ToolResult {
  if (!isToolName(name)) return no(`there is no tool called ${name}`)
  const { input, target: targetOf, run } = STORY_TOOLS[name] as unknown as Tool<z.ZodType>
  const parsed = input.safeParse(rawInput)
  if (!parsed.success) return no(whatIsWrong(parsed.error))
  const target = targetOf(parsed.data)
  const { only } = limits
  if (only && (only.part !== target.part || only.id !== target.id))
    return no(`only the ${only.part} "${only.id}" may change this time`)

  const next = CreatedStory.safeParse(run(story, parsed.data))
  if (!next.success) return no(whatIsWrong(next.error))
  const picture = pictureOf(next.data, target)
  if (picture && !limits.hasPicture(picture)) return no(`there is no picture called ${picture}`)
  const find = (from: CreatedStory) => itemsOf(from, target.part).find(({ id }) => id === target.id)
  const [before, after] = [find(story), find(next.data)]
  if (name.startsWith('remove_') && (!before || after))
    return no(before ? 'a story needs at least one' : `there is no ${target.part} "${target.id}"`)
  const did = !after ? 'removed' : before ? 'changed' : 'added'
  return {
    ok: true,
    story: next.data,
    change: { ...target, did, name: (after ?? before)?.name ?? '' },
  }
}
