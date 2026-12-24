import {
  type CreatedEnding,
  type CreatedScene,
  type CreatedStory,
  FINISH,
  optionsOf,
  type StoryCondition,
  type StoryLine,
  type StoryOutcome,
} from './createdStory.ts'
import type { Locale } from './scenario.ts'
import type { Staging } from './staging.ts'

/** One change to a story. Nothing is ever changed in place, so undo can keep the old one. */
export type Edit = (story: CreatedStory) => CreatedStory
export type CastMember = CreatedStory['cast'][number]
export type StoryMeter = CreatedStory['meters'][number]
export type Option = ReturnType<typeof optionsOf>[number]
export type Ask = Extract<CreatedScene['after'], { kind: 'ask' }>

const DEFAULT_BACKDROP = 'backdrop.classroom-r301'
const METER_START = -2
/** One good answer away, so a story with a single question can already end well. */
const METER_GOAL = 1

const idsOf = ({ cast, meters, scenes, endings }: CreatedStory) =>
  new Set([cast, meters, scenes, endings, scenes.flatMap(optionsOf)].flat().map(({ id }) => id))

export function freeId(story: CreatedStory, prefix: string): string {
  const taken = idsOf(story)
  let number = 1
  while (taken.has(`${prefix}-${number}`)) number++
  return `${prefix}-${number}`
}

const patchById = <T extends { id: string }>(list: readonly T[], id: string, patch: Partial<T>) =>
  list.map((item) => (item.id === id ? { ...item, ...patch } : item))

export const patchScene =
  (id: string, patch: Partial<CreatedScene>): Edit =>
  (story) => ({ ...story, scenes: patchById(story.scenes, id, patch) })
export const patchEnding =
  (id: string, patch: Partial<CreatedEnding>): Edit =>
  (story) => ({ ...story, endings: patchById(story.endings, id, patch) })

/** Without `stage`, the line is directed by its own words again. */
export function stageLine(
  part: 'scene' | 'ending',
  id: string,
  at: number,
  stage: Staging | undefined,
): Edit {
  const restage = <T extends { id: string; lines: StoryLine[] }>(list: readonly T[]) =>
    list.map((item) => {
      if (item.id !== id) return item
      const lines = item.lines.map(({ stage: old, ...line }, index) => {
        const next = index === at ? stage : old
        return next && Object.keys(next).length > 0 ? { ...line, stage: next } : line
      })
      return { ...item, lines }
    })
  return (story) =>
    part === 'scene'
      ? { ...story, scenes: restage(story.scenes) }
      : { ...story, endings: restage(story.endings) }
}

export const patchCast =
  (id: string, patch: Partial<CastMember>): Edit =>
  (story) => ({ ...story, cast: patchById(story.cast, id, patch) })
export const patchMeter =
  (id: string, patch: Partial<StoryMeter>): Edit =>
  (story) => ({ ...story, meters: patchById(story.meters, id, patch) })

const emptyScene = (id: string, name: string, backdrop: string, next: string): CreatedScene => ({
  id,
  name,
  backdrop,
  lines: [{ say: '' }],
  after: { kind: 'go', next },
})

function mapOutcomes(
  scene: CreatedScene,
  change: <T extends StoryOutcome>(way: T) => T,
): CreatedScene {
  const { after } = scene
  if (after.kind === 'go') return { ...scene, after: change(after) }
  const { options, say } = after
  return {
    ...scene,
    after: {
      ...after,
      options: options.map(change),
      ...(say && {
        say: { ...say, believed: change(say.believed), doubted: change(say.doubted) },
      }),
    },
  }
}

/** Puts a new scene right behind this one, in the same place. `joins` makes the story go through it. */
export const addSceneAfter =
  (from: string, id: string, name: string, joins = true): Edit =>
  (story) => {
    const index = story.scenes.findIndex((scene) => scene.id === from)
    const before = story.scenes[index]
    if (!before) return story
    const next = before.after.kind === 'go' ? before.after.next : FINISH
    const scenes = [...story.scenes]
    if (joins) {
      scenes[index] = mapOutcomes(before, (way) => (way.next === next ? { ...way, next: id } : way))
    }
    scenes.splice(index + 1, 0, emptyScene(id, name, before.backdrop, next))
    return { ...story, scenes }
  }

const mapConditions = (
  story: CreatedStory,
  change: (when: StoryCondition) => StoryCondition,
): CreatedStory => ({
  ...story,
  scenes: story.scenes.map((scene) =>
    scene.after.kind === 'go'
      ? scene
      : {
          ...scene,
          after: {
            ...scene.after,
            options: scene.after.options.map(({ needs, ...option }) => ({
              ...option,
              ...(needs && { needs: change(needs) }),
            })),
          },
        },
  ),
  endings: story.endings.map(({ when, ...ending }) => ({
    ...ending,
    ...(when && { when: change(when) }),
  })),
})

const forgetPicks = (gone: readonly string[]) => (story: CreatedStory) =>
  mapConditions(story, (when) => ({
    ...when,
    picked: when.picked.filter((id) => !gone.includes(id)),
  }))

/** Whatever led here goes on to where this scene led. */
export const removeScene =
  (id: string): Edit =>
  (story) => {
    const scene = story.scenes.find((other) => other.id === id)
    if (!scene || story.scenes.length === 1) return story
    const { after } = scene
    const onward =
      after.kind === 'go' ? after.next : (after.options[0]?.next ?? after.say?.believed.next)
    const next = onward && onward !== id ? onward : FINISH
    const scenes = story.scenes
      .filter((other) => other.id !== id)
      .map((other) => mapOutcomes(other, (way) => (way.next === id ? { ...way, next } : way)))
    return forgetPicks(optionsOf(scene).map((option) => option.id))({ ...story, scenes })
  }

const firstNext = ({ after }: CreatedScene) =>
  after.kind === 'go' ? after.next : (after.options[0]?.next ?? after.say?.believed.next ?? FINISH)

/** Switches between a scene that runs on and one where the player has to answer. */
export const setAsks =
  (id: string, asks: boolean, prompt: string): Edit =>
  (story) => {
    const scene = story.scenes.find((other) => other.id === id)
    if (!scene || asks === (scene.after.kind === 'ask')) return story
    const next = firstNext(scene)
    if (!asks) {
      const gone = optionsOf(scene).map((option) => option.id)
      return forgetPicks(gone)(patchScene(id, { after: { kind: 'go', next } })(story))
    }
    const first = freeId(story, 'option')
    const second = `${first}-b`
    return patchScene(id, {
      after: {
        kind: 'ask',
        prompt,
        options: [first, second].map((option) => ({ id: option, label: '', next })),
      },
    })(story)
  }

const patchAsk =
  (id: string, change: (ask: Ask) => Ask): Edit =>
  (story) => ({
    ...story,
    scenes: story.scenes.map((scene) =>
      scene.id === id && scene.after.kind === 'ask'
        ? { ...scene, after: change(scene.after) }
        : scene,
    ),
  })

export const setPrompt = (id: string, prompt: string) => patchAsk(id, (ask) => ({ ...ask, prompt }))

export const addOption =
  (scene: string): Edit =>
  (story) =>
    patchAsk(scene, (ask) => ({
      ...ask,
      options: [
        ...ask.options,
        { id: freeId(story, 'option'), label: '', next: ask.options.at(-1)?.next ?? FINISH },
      ],
    }))(story)

export const patchOption = (scene: string, id: string, patch: Partial<Option>) =>
  patchAsk(scene, (ask) => ({ ...ask, options: patchById(ask.options, id, patch) }))

export const removeOption =
  (scene: string, id: string): Edit =>
  (story) =>
    forgetPicks([id])(
      patchAsk(scene, (ask) => ({
        ...ask,
        options: ask.options.filter((option) => option.id !== id),
      }))(story),
    )

export const setSay = (scene: string, say: Ask['say']) =>
  patchAsk(scene, ({ say: _, ...ask }) => ({ ...ask, ...(say && { say }) }))

export const addCast =
  (portrait: string, name: string): Edit =>
  (story) => ({
    ...story,
    cast: [...story.cast, { id: freeId(story, 'cast'), name, portrait, about: '' }],
  })

/** Their lines stay, read by the narrator, so no writing is lost. */
export const removeCast =
  (id: string): Edit =>
  (story) => {
    const cast = story.cast.filter((member) => member.id !== id)
    const heir = cast[0]?.id
    if (!heir) return story
    const unvoice = <T extends { who?: string | undefined }>({ who, ...line }: T) =>
      ({ ...line, ...(who && who !== id && { who }) }) as T
    const leaves = ({ stage, ...line }: StoryLine): StoryLine => {
      const { moves, ...kept } = stage ?? {}
      const left = moves?.filter((move) => move.who !== id) ?? []
      const next = { ...kept, ...(left.length > 0 && { moves: left }) }
      return unvoice({ ...line, ...(Object.keys(next).length > 0 && { stage: next }) })
    }
    const scenes = story.scenes.map((scene) => {
      const read = mapOutcomes({ ...scene, lines: scene.lines.map(leaves) }, (way) =>
        way.reply ? { ...way, reply: unvoice(way.reply) } : way,
      )
      const { after } = read
      if (after.kind !== 'ask' || after.say?.to !== id) return read
      return { ...read, after: { ...after, say: { ...after.say, to: heir } } }
    })
    const endings = story.endings.map((ending) => ({
      ...ending,
      lines: ending.lines.map(leaves),
    }))
    return { ...story, cast, scenes, endings }
  }

export const addMeter =
  (label: string): Edit =>
  (story) => ({
    ...story,
    meters: [
      ...story.meters,
      { id: freeId(story, 'meter'), label, start: METER_START, goal: METER_GOAL },
    ],
  })

export const removeMeter =
  (id: string): Edit =>
  (story) => {
    const scenes = story.scenes.map((scene) =>
      mapOutcomes(scene, (way) => {
        if (way.change?.[id] === undefined) return way
        const { [id]: _, ...change } = way.change
        return { ...way, change }
      }),
    )
    const meters = story.meters.filter((meter) => meter.id !== id)
    return mapConditions({ ...story, meters, scenes }, (when) => ({
      ...when,
      meters: when.meters.filter((meter) => meter.id !== id),
    }))
  }

/** New endings go first: the last one is what happens when nothing else fits. */
export const addEnding: Edit = (story) => {
  const [meter] = story.meters
  const ending: CreatedEnding = {
    id: freeId(story, 'ending'),
    title: '',
    text: '',
    tone: 'good',
    lines: [],
    when: { meters: meter ? [{ id: meter.id, min: meter.goal }] : [], picked: [] },
  }
  return { ...story, endings: [ending, ...story.endings] }
}

/** Whichever ending comes last catches everyone, so it cannot ask for anything. */
export const setEndings =
  (endings: readonly CreatedEnding[]): Edit =>
  (story) => ({
    ...story,
    endings: endings.map((ending, index) => {
      if (index < endings.length - 1) return ending
      const { when: _, ...open } = ending
      return open
    }),
  })

export const removeEnding =
  (id: string): Edit =>
  (story) =>
    story.endings.length === 1
      ? story
      : setEndings(story.endings.filter((ending) => ending.id !== id))(story)

export interface BlankCopy {
  scene: string
  lead: string
  meter: string
}

/** The smallest story there is: one scene, one character, one meter, saved or caught. */
export const blankStory = (locale: Locale, copy: BlankCopy): CreatedStory => ({
  locale,
  title: '',
  tagline: '',
  cast: [
    { id: 'cast-1', name: copy.lead, portrait: 'cast.classroom-r301.ajarn-pae.neutral', about: '' },
  ],
  meters: [{ id: 'meter-1', label: copy.meter, start: METER_START, goal: METER_GOAL }],
  scenes: [emptyScene('scene-1', copy.scene, DEFAULT_BACKDROP, FINISH)],
  endings: [
    {
      id: 'ending-1',
      title: '',
      text: '',
      tone: 'good',
      lines: [],
      when: { meters: [{ id: 'meter-1', min: METER_GOAL }], picked: [] },
    },
    { id: 'ending-2', title: '', text: '', tone: 'bad', lines: [] },
  ],
  words: { must: [], banned: [] },
  rules: { judge: 'ai', rounds: 3, strictness: 'normal' },
  remix: true,
})
