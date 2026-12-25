import { z } from 'zod'
import {
  CreatedCastMember,
  CreatedEnding,
  CreatedMeter,
  CreatedScene,
  CreatedStory,
  CREATED_STORY_LIMITS as LIMITS,
  type StoryLine,
  StoryRules,
  StoryWords,
} from './createdStory.ts'
import { readVoiceName } from './library.ts'
import { OwnEffect } from './ownEffect.ts'
import { ClipName, Staging } from './staging.ts'
import {
  removeCast,
  removeEffect,
  removeEnding,
  removeMeter,
  removeScene,
  setEndings,
  stageLine,
} from './storyEdit.ts'

export type StoryPart = 'story' | 'cast' | 'meter' | 'scene' | 'ending' | 'effect'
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
  /** Why this cannot be done to this story. */
  refuse?: (story: CreatedStory, input: z.output<Input>) => string | undefined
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

// Rewriting a scene is about its words. How it is staged has a tool of its own, which also keeps
// what the model has to read short.
const WordsOnly = z
  .array(z.object(CreatedScene.shape.lines.element.omit({ stage: true }).shape))
  .max(LIMITS.lines)
const SceneWords = CreatedScene.extend({ lines: WordsOnly.min(1) })
const EndingWords = CreatedEnding.extend({ lines: WordsOnly.default([]) })

/** Lines that are still said the same way stay staged the way they were. */
const keepStaging = (before: readonly StoryLine[], after: readonly StoryLine[]): StoryLine[] =>
  after.map((line) => {
    const stage = before.find(({ who, say }) => who === line.who && say === line.say)?.stage
    return stage ? { ...line, stage } : line
  })
const linesOf = (list: readonly { id: string; lines: StoryLine[] }[], id: string) =>
  list.find((item) => item.id === id)?.lines ?? []

const lineOf = (story: CreatedStory, part: 'scene' | 'ending', id: string, line: number) =>
  linesOf(part === 'scene' ? story.scenes : story.endings, id)[line]

/** Everything that can be done to a story from outside the studio's own panels. */
export const STORY_TOOLS = {
  set_story: tool({
    description: [
      'Set what players see before they start, or the rules. Leave out what should stay.',
      'tagline is one line under the title; synopsis says in two to four sentences what the player is caught in, without giving an ending away. mood and genre say where it is found. cover is the picture on its card: who (id of a character), pose (their expression) and backdrop; what it leaves out comes from the first scene.',
      'words: must help an excuse, banned hurt it.',
    ].join(' '),
    input: z
      .object({
        title: shape.title.optional(),
        tagline: shape.tagline.optional(),
        synopsis: shape.synopsis,
        mood: shape.mood,
        genre: shape.genre,
        cover: shape.cover,
        words: StoryWords.optional(),
        rules: StoryRules.optional(),
      })
      .strict(),
    target: () => ({ part: 'story', id: 'story' }),
    refuse: ({ cast }, { cover }) =>
      cover?.who && cast.every(({ id }) => id !== cover.who)
        ? `there is no character "${cover.who}"`
        : undefined,
    run: (story, change) => ({ ...story, ...change }),
  }),
  put_character: tool({
    description:
      'Add a character, or replace the one with the same id. `voice` is the id of a character of the game whose voice they speak with; leave it out and it fits the portrait.',
    input: CreatedCastMember,
    target: ({ id }) => ({ part: 'cast', id }),
    run: (story, member) => {
      // Somebody's own voice is only ever put there, or taken away, by hand.
      const { voice, ...rest } = member
      const before = story.cast.find(({ id }) => id === member.id)?.voice
      const isByHand = readVoiceName(before) ?? readVoiceName(voice)
      const kept = isByHand ? before : (voice ?? before)
      return { ...story, cast: put(story.cast, { ...rest, ...(kept && { voice: kept }) }) }
    },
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
    input: z.object({ scene: SceneWords, after: ItemId.optional() }).strict(),
    target: ({ scene }) => ({ part: 'scene', id: scene.id }),
    run: (story, { scene, after }) => {
      const lines = keepStaging(linesOf(story.scenes, scene.id), scene.lines)
      return { ...story, scenes: put(story.scenes, { ...scene, lines }, after) }
    },
  }),
  remove_scene: tool({
    description: 'Remove a scene. What led to it leads on to where it led.',
    input: byId,
    target: ({ id }) => ({ part: 'scene', id }),
    run: (story, { id }) => removeScene(id)(story),
  }),
  put_ending: tool({
    description:
      'Add an ending, or replace the one with the same id. Endings are tried from first to last, and the first that fits wins. The last one catches everyone, so its `when` is dropped. A new ending is tried before the others, so it needs a `when`; to change what everyone else gets, replace the last one.',
    input: EndingWords,
    target: ({ id }) => ({ part: 'ending', id }),
    refuse: ({ endings }, { id, when }) => {
      const last = endings.at(-1)
      if (when || !last || id === last.id) return
      return `"${last.id}" already catches everyone who gets no other ending, and "${id}" would hide it. Give "${id}" a \`when\`, or replace "${last.id}" instead`
    },
    run: (story, words) => {
      const lines = keepStaging(linesOf(story.endings, words.id), words.lines)
      const ending = { ...words, lines }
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
  put_effect: tool({
    description:
      'Write an effect the stage does not have, or replace the one with the same id. First read the skill "own-effects": it says what the code is given. Prefer the effects of direct_line when one of them does the job. Afterwards let a line play it with direct_line, under `own`.',
    input: OwnEffect,
    target: ({ id }) => ({ part: 'effect', id }),
    run: (story, effect) => ({ ...story, effects: put(story.effects ?? [], effect) }),
  }),
  remove_effect: tool({
    description: "Remove one of the story's own effects, also from the lines that play it.",
    input: byId,
    target: ({ id }) => ({ part: 'effect', id }),
    run: (story, { id }) => removeEffect(id)(story),
  }),
  direct_line: tool({
    description: [
      'Decide what the stage does during one line of a scene or an ending. `line` counts from 0. This replaces how the line was staged before; whatever you leave out, the stage chooses from the words. Leave out `stage` to give all of it back.',
      'effects (one per group plays at a time; `at` 0-1 is when it starts within the line): words: pop, wave, tremble, whisper. Speaker: hop, lunge (at the viewer), fear (shivers), knock (sent flying), aura (powers up). Camera: push (slow zoom), snap (sudden zoom), shake, tilt. Light: spot, flicker, flash. Screen: lines (speed lines), bars (cinema bars). Over the head: bang (!), ask (?), sweat, anger, love, stars, laugh. Crowd: comments, storm (hearts), combo (laugh counter). An empty list keeps the stage still.',
      'shots move over the picture of the place: pan, pull, closer, rise, cuts, blur, hand (shaky), manga (panels), shade (a shadow appears). cut hides a change of place. card fills the screen before the line, like "three hours later". music and mood stay until the place changes.',
      'moves send characters around while the line is said: keys from the first to the last moment (at 0-1), x -100 left edge to 100 right edge, y negative is up, size and tilt; the stage fills in between. Someone at x 160 is out of sight. Give 2-6 keys.',
      'voice is how the line is said: tone (one feeling), sound (one sound before the words, on few lines), gap (how soon the next line follows: none cuts in, quick, long), through (radio, phone, hall for an echo, thought). Left out, the voice follows the words, what the speaker does in (brackets) and their face, which is usually best.',
      'own plays effects that were written for this story with put_effect.',
    ].join(' '),
    input: z
      .object({
        part: z.enum(['scene', 'ending']),
        id: ItemId,
        line: z.number().int().min(0),
        stage: Staging.omit({ clip: true }).optional(),
      })
      .strict(),
    target: ({ part, id }) => ({ part, id }),
    refuse: (story, { part, id, line, stage }) => {
      const lines = linesOf(part === 'scene' ? story.scenes : story.endings, id)
      if (!lines[line]) return `the ${part} "${id}" has ${lines.length} lines, counted from 0`
      const lost = stage?.own?.find((own) => !story.effects?.some((effect) => effect.id === own.id))
      if (lost) return `there is no own effect "${lost.id}"; write it with put_effect first`
    },
    run: (story, { part, id, line, stage }) => {
      // Its creator paid for the clip and put it there, so new directions leave it in place.
      const clip = linesOf(part === 'scene' ? story.scenes : story.endings, id)[line]?.stage?.clip
      return stageLine(part, id, line, clip ? { ...stage, clip } : stage)(story)
    },
  }),
  show_clip: tool({
    description:
      'Show a clip from their library during one line, or take it away again by leaving out `clip`. `line` counts from 0.',
    input: z
      .object({
        part: z.enum(['scene', 'ending']),
        id: ItemId,
        line: z.number().int().min(0),
        clip: ClipName.optional(),
      })
      .strict(),
    target: ({ part, id }) => ({ part, id }),
    refuse: (story, { part, id, line }) =>
      lineOf(story, part, id, line) ? undefined : `the ${part} "${id}" has no line ${line}`,
    run: (story, { part, id, line, clip }) => {
      const { clip: _, ...stage } = lineOf(story, part, id, line)?.stage ?? {}
      const next = { ...stage, ...(clip && { clip }) }
      return stageLine(part, id, line, Object.keys(next).length > 0 ? next : undefined)(story)
    },
  }),
} as const
export type StoryToolName = keyof typeof STORY_TOOLS

const isToolName = (name: string): name is StoryToolName => Object.hasOwn(STORY_TOOLS, name)

const itemsOf = (story: CreatedStory, part: StoryPart): { id: string; name: string }[] => {
  if (part === 'cast') return story.cast
  if (part === 'meter') return story.meters.map(({ id, label }) => ({ id, name: label }))
  if (part === 'scene') return story.scenes
  if (part === 'effect') return story.effects ?? []
  if (part === 'ending') return story.endings.map(({ id, title }) => ({ id, name: title }))
  return [{ id: 'story', name: story.title }]
}

export interface StoryToolLimits {
  /** Whether a picture or clip exists. Stories may only use those that do. */
  hasPicture: (id: string) => boolean
  /** What keeps the code of an effect from running at all. Only the server can tell. */
  codeError?: ((code: string) => string | undefined) | undefined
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
  return part === 'story' ? story.cover?.backdrop : undefined
}

/** Runs one tool. A refusal says what to do differently, for whoever called it. */
export function runStoryTool(
  story: CreatedStory,
  name: string,
  rawInput: unknown,
  limits: StoryToolLimits,
): ToolResult {
  if (!isToolName(name)) return no(`there is no tool called ${name}`)
  const { input, target: targetOf, refuse, run } = STORY_TOOLS[name] as unknown as Tool<z.ZodType>
  const parsed = input.safeParse(rawInput)
  if (!parsed.success) return no(whatIsWrong(parsed.error))
  const target = targetOf(parsed.data)
  const { only } = limits
  if (only && (only.part !== target.part || only.id !== target.id))
    return no(`only the ${only.part} "${only.id}" may change this time`)

  const code = name === 'put_effect' ? (parsed.data as OwnEffect).code : undefined
  const refusal = refuse?.(story, parsed.data) ?? (code && limits.codeError?.(code))
  if (refusal) return no(refusal)

  const next = CreatedStory.safeParse(run(story, parsed.data))
  if (!next.success) return no(whatIsWrong(next.error))
  const picture = pictureOf(next.data, target)
  if (picture && !limits.hasPicture(picture)) return no(`there is no picture called ${picture}`)
  const { clip } = parsed.data as { clip?: string }
  if (clip && !limits.hasPicture(clip)) return no(`there is no clip called ${clip}`)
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
