import {
  CREATED_STORY_LIMITS,
  type CreatedEnding,
  type CreatedScene,
  type CreatedStory,
  FINISH,
  firstNextOfAfter,
  optionsOf,
  type StoryCondition,
  type StoryDeal,
  type StoryLine,
  type StoryOutcome,
  thingsIn,
  withOpeningLines,
} from './createdStory.ts'
import type { StoryItem } from './item.ts'
import { clipName, readOwnAsset, readVoiceName } from './library.ts'
import type { OwnEffect } from './ownEffect.ts'
import { picturesOnPhone } from './phone.ts'
import type { Locale } from './scenario.ts'
import type { Staging } from './staging.ts'
import type { StoryThing } from './thing.ts'

/** One change to a story. Nothing is ever changed in place, so undo can keep the old one. */
export type Edit = (story: CreatedStory) => CreatedStory
export type CastMember = CreatedStory['cast'][number]
export type StoryMeter = CreatedStory['meters'][number]
export type Option = ReturnType<typeof optionsOf>[number]
export type Ask = Extract<CreatedScene['after'], { kind: 'ask' }>

const DEFAULT_BACKDROP = 'backdrop.classroom-r301'
const DEFAULT_PORTRAIT = 'cast.classroom-r301.ajarn-pae.neutral'
const METER_START = -2
/** One good answer away, so a story with a single question can already end well. */
const METER_GOAL = 1

const dealsOf = ({ scenes }: Pick<CreatedStory, 'scenes'>) =>
  scenes.flatMap(({ deals = [] }) => deals)

const idsOf = ({
  cast,
  meters,
  scenes,
  endings,
  effects = [],
  items = [],
  oldLies = [],
}: CreatedStory) =>
  new Set(
    [
      cast,
      meters,
      scenes,
      endings,
      effects,
      items,
      oldLies,
      scenes.flatMap(optionsOf),
      thingsIn({ scenes }),
      dealsOf({ scenes }),
    ]
      .flat()
      .map(({ id }) => id),
  )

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

export type LinePart = 'scene' | 'ending'

const editLines = (
  part: LinePart,
  id: string,
  change: (lines: readonly StoryLine[], story: CreatedStory) => StoryLine[],
): Edit => {
  const inPart = <T extends { id: string; lines: StoryLine[] }>(
    list: readonly T[],
    story: CreatedStory,
  ) => list.map((item) => (item.id === id ? { ...item, lines: change(item.lines, story) } : item))
  return (story) =>
    part === 'scene'
      ? { ...story, scenes: inPart(story.scenes, story) }
      : { ...story, endings: inPart(story.endings, story) }
}

/** Without `stage`, the lines are directed by their own words again. */
export const stageLines = (
  part: LinePart,
  id: string,
  at: readonly number[],
  stage: Staging | undefined,
): Edit =>
  editLines(part, id, (lines) =>
    lines.map(({ stage: old, ...line }, index) => {
      const next = at.includes(index) ? stage : old
      return next && Object.keys(next).length > 0 ? { ...line, stage: next } : line
    }),
  )
export const stageLine = (
  part: LinePart,
  id: string,
  at: number,
  stage: Staging | undefined,
): Edit => stageLines(part, id, [at], stage)

/** A scene always says something, so taking its last line leaves an empty one. */
export const removeLines = (part: LinePart, id: string, at: readonly number[]): Edit =>
  editLines(part, id, (lines) => {
    const left = lines.filter((_, index) => !at.includes(index))
    return left.length === 0 && part === 'scene' ? [{ say: '' }] : left
  })

/** A line from another story may name somebody or an effect that is not in this one. */
function fitStory(
  { who, pose, stage, ...line }: StoryLine,
  { cast, effects = [] }: CreatedStory,
): StoryLine {
  const isHere = (id: string) => cast.some((member) => member.id === id)
  const { moves, stand, own, ...kept } = stage ?? {}
  const left = moves?.filter((move) => isHere(move.who)) ?? []
  const standing = stand?.filter(({ who }) => isHere(who)) ?? []
  const known = own?.filter(({ id }) => effects.some((effect) => effect.id === id)) ?? []
  const next = {
    ...kept,
    ...(left.length > 0 && { moves: left }),
    ...(standing.length > 0 && { stand: standing }),
    ...(known.length > 0 && { own: known }),
  }
  const speaks = who !== undefined && (who === 'you' || isHere(who))
  return {
    ...line,
    ...(speaks && { who, ...(pose && { pose }) }),
    ...(Object.keys(next).length > 0 && { stage: next }),
  }
}

/** Puts lines behind this one, as many as still fit. */
export const pasteLines = (
  part: LinePart,
  id: string,
  after: number,
  copied: readonly StoryLine[],
): Edit =>
  editLines(part, id, (lines, story) => {
    const room = CREATED_STORY_LIMITS.lines - lines.length
    const pasted = copied.slice(0, Math.max(0, room)).map((line) => fitStory(line, story))
    return [...lines.slice(0, after + 1), ...pasted, ...lines.slice(after + 1)]
  })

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
  const deals = scene.deals?.map((deal) => {
    // A deal that leads nowhere is still something somebody answers.
    const { next, ...changed } = change({ ...deal, next: deal.next ?? '' })
    return next ? { ...changed, next } : changed
  })
  const base = { ...scene, ...(deals && { deals }) }
  switch (after.kind) {
    case 'ask': {
      const { options, say } = after
      const timeoutNext = after.timeoutNext ? change({ next: after.timeoutNext }).next : undefined
      return {
        ...base,
        after: {
          ...after,
          ...(timeoutNext && { timeoutNext }),
          options: options.map(change),
          ...(say && {
            say: {
              ...say,
              ...(say.outcomes && { outcomes: say.outcomes.map(change) }),
              believed: change(say.believed),
              doubted: change(say.doubted),
            },
          }),
        },
      }
    }
    case 'evidence':
      return {
        ...base,
        after: {
          ...after,
          matches: after.matches.map((match) => ({ ...match, outcome: change(match.outcome) })),
          wrong: change(after.wrong),
        },
      }
    case 'input':
      return {
        ...base,
        after: { ...after, correct: change(after.correct), wrong: change(after.wrong) },
      }
    case 'slider':
      return {
        ...base,
        after: {
          ...after,
          ranges: after.ranges.map((range) => ({ ...range, outcome: change(range.outcome) })),
        },
      }
    case 'minigame':
      return {
        ...base,
        after: {
          ...after,
          outcomes: {
            ...(after.outcomes.great && { great: change(after.outcomes.great) }),
            win: change(after.outcomes.win),
            lose: change(after.outcomes.lose),
          },
        },
      }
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

/** The same scene once more. A story that runs on goes through both; after a question, nothing leads to the copy yet. */
export const copyScene =
  (from: string, id: string): Edit =>
  (story) => {
    const scene = story.scenes.find((other) => other.id === from)
    if (!scene) return story
    const { after } = scene
    const option = freeId(story, 'option')
    const thing = freeId(story, 'thing')
    const deal = freeId(story, 'deal')
    const copy: CreatedScene = {
      ...scene,
      id,
      ...(scene.things && {
        things: scene.things.map((old, index) => ({ ...old, id: `${thing}-${index + 1}` })),
      }),
      ...(scene.deals && {
        deals: scene.deals.map((old, index) => ({ ...old, id: `${deal}-${index + 1}` })),
      }),
      ...(after.kind === 'ask' && {
        after: {
          ...after,
          options: after.options.map((old, index) => ({ ...old, id: `${option}-${index + 1}` })),
        },
      }),
    }
    return {
      ...story,
      scenes: story.scenes.flatMap((other) => {
        if (other.id !== from) return [other]
        const first: CreatedScene =
          after.kind === 'go' ? { ...scene, after: { kind: 'go', next: id } } : scene
        return [first, copy]
      }),
    }
  }

const mapConditions = (
  story: CreatedStory,
  change: (when: StoryCondition) => StoryCondition,
): CreatedStory => ({
  ...story,
  ...(story.map && {
    map: story.map.map(({ needs, ...place }) => ({
      ...place,
      ...(needs && { needs: change(needs) }),
    })),
  }),
  scenes: story.scenes.map((scene) =>
    scene.after.kind !== 'ask'
      ? scene
      : {
          ...scene,
          ...(scene.deals && {
            deals: scene.deals.map(({ needs, ...deal }) => ({
              ...deal,
              ...(needs && { needs: change(needs) }),
            })),
          }),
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

/** Without its key it simply opens. */
function unlocked<T extends { with?: string | undefined }>(
  lock: T,
  isGone: (id: string | undefined) => boolean,
): T {
  const { with: key, ...open } = lock
  return isGone(key) ? (open as T) : lock
}

/** Whatever asked for these things, gave them or hid them no longer does. */
const forgetThings = (gone: readonly string[]) => (story: CreatedStory) => {
  const isGone = (id: string | undefined) => id !== undefined && gone.includes(id)
  const left = mapConditions(story, ({ found = [], ...when }) => {
    const kept = found.filter((id) => !gone.includes(id))
    return { ...when, ...(kept.length > 0 && { found: kept }) }
  })
  return {
    ...left,
    scenes: left.scenes.map((scene) => ({
      ...scene,
      ...(scene.deals && {
        deals: scene.deals.filter(({ wants, gives }) => !isGone(wants) && !isGone(gives)),
      }),
      ...(scene.things && {
        things: scene.things.map(({ hidden, door, ...thing }) => ({
          ...thing,
          ...(hidden && !isGone(hidden.gives) && { hidden: unlocked(hidden, isGone) }),
          ...(door && { door: unlocked(door, isGone) }),
        })),
      }),
    })),
  }
}

export const putItem =
  (item: StoryItem): Edit =>
  ({ items = [], ...story }) => ({
    ...story,
    items: items.some(({ id }) => id === item.id)
      ? items.map((old) => (old.id === item.id ? item : old))
      : [...items, item],
  })

export const removeItem =
  (id: string): Edit =>
  ({ items = [], ...story }) => {
    const left = items.filter((item) => item.id !== id)
    return forgetThings([id])({ ...story, ...(left.length > 0 && { items: left }) })
  }

export const setDeals =
  (id: string, deals: readonly StoryDeal[]): Edit =>
  (story) => ({
    ...story,
    scenes: story.scenes.map((scene) => {
      if (scene.id !== id) return scene
      const { deals: _, ...rest } = scene
      return { ...rest, ...(deals.length > 0 && { deals: [...deals] }) }
    }),
  })

export const setDark =
  (id: string, isDark: boolean): Edit =>
  (story) => ({
    ...story,
    scenes: story.scenes.map((scene) => {
      if (scene.id !== id) return scene
      const { dark: _, ...rest } = scene
      return isDark ? { ...rest, dark: true } : rest
    }),
  })

export const setHelper =
  (who: string | undefined): Edit =>
  ({ helper: _, ...story }) => ({ ...story, ...(who && { helper: who }) })

export const setMap =
  (places: NonNullable<CreatedStory['map']>): Edit =>
  ({ map: _, ...story }) => ({ ...story, ...(places.length > 0 && { map: places }) })

const withoutDoorsTo = (scene: CreatedScene, id: string): CreatedScene =>
  scene.things?.some(({ door }) => door?.to === id)
    ? {
        ...scene,
        things: scene.things.map(({ door, ...thing }) =>
          door && door.to !== id ? { ...thing, door } : thing,
        ),
      }
    : scene

/** Whatever led here goes on to where this scene led. */
export const removeScene =
  (id: string): Edit =>
  (story) => {
    const scene = story.scenes.find((other) => other.id === id)
    if (!scene || story.scenes.length === 1) return story
    const { after } = scene
    const onward = firstNextOfAfter(after)
    const next = onward && onward !== id ? onward : FINISH
    const scenes = story.scenes
      .filter((other) => other.id !== id)
      .map((other) => mapOutcomes(other, (way) => (way.next === id ? { ...way, next } : way)))
      .map((other) => withoutDoorsTo(other, id))
    const map = (story.map ?? []).filter((place) => place.scene !== id)
    const left = setMap(map)(
      forgetPicks(optionsOf(scene).map((option) => option.id))({ ...story, scenes }),
    )
    return forgetThings(thingsIn({ scenes: [scene] }).map((thing) => thing.id))(left)
  }

/** Puts something in a scene, or changes it there. One id is only ever in one place. */
export const putThing =
  (scene: string, thing: StoryThing): Edit =>
  (story) => ({
    ...story,
    scenes: story.scenes.map((item) => {
      const { things = [], ...rest } = item
      const others = things.filter(({ id }) => id !== thing.id)
      if (item.id !== scene)
        return others.length === things.length ? item : withThings(rest, others)
      const isHere = others.length < things.length
      return withThings(
        rest,
        isHere ? things.map((old) => (old.id === thing.id ? thing : old)) : [...things, thing],
      )
    }),
  })

const withThings = (scene: CreatedScene, things: StoryThing[]): CreatedScene => ({
  ...scene,
  ...(things.length > 0 && { things }),
})

/** What depended on finding it no longer does. */
export const removeThing =
  (id: string): Edit =>
  (story) =>
    forgetThings([id])({
      ...story,
      scenes: story.scenes.map(({ things = [], ...scene }) =>
        withThings(
          scene,
          things.filter((thing) => thing.id !== id),
        ),
      ),
    })

const firstNext = ({ after }: CreatedScene) => firstNextOfAfter(after)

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
      const { moves, stand, ...kept } = stage ?? {}
      const left = moves?.filter((move) => move.who !== id) ?? []
      const standing = stand?.filter(({ who }) => who !== id) ?? []
      const next = {
        ...kept,
        ...(left.length > 0 && { moves: left }),
        ...(standing.length > 0 && { stand: standing }),
      }
      return unvoice({ ...line, ...(Object.keys(next).length > 0 && { stage: next }) })
    }
    const scenes = story.scenes.map((scene) => {
      const read = mapOutcomes({ ...scene, lines: scene.lines.map(leaves) }, (way) =>
        way.reply ? { ...way, reply: unvoice(way.reply) } : way,
      )
      const deals = read.deals?.filter(({ who }) => who !== id)
      if (deals) read.deals = deals
      const { after } = read
      if (after.kind !== 'ask' || after.say?.to !== id) return read
      return { ...read, after: { ...after, say: { ...after.say, to: heir } } }
    })
    const endings = story.endings.map((ending) => ({
      ...ending,
      lines: ending.lines.map(leaves),
    }))
    const oldLies = story.oldLies?.filter(({ who }) => who !== id)
    const { helper, ...rest } = story
    return {
      ...rest,
      ...withOpeningLines(story, (lines) => lines.map(leaves)),
      cast,
      scenes,
      endings,
      ...(oldLies && { oldLies }),
      ...(helper && helper !== id && { helper }),
    }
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
    const scenes = story.scenes.map((scene) => {
      const kept = mapOutcomes(scene, (way) => {
        if (way.change?.[id] === undefined) return way
        const { [id]: _, ...change } = way.change
        return { ...way, change }
      })
      const deals = kept.deals?.map(({ price, ...deal }) =>
        price && price.meter !== id ? { ...deal, price } : deal,
      )
      return deals ? { ...kept, deals } : kept
    })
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
  cast: [{ id: 'cast-1', name: copy.lead, portrait: DEFAULT_PORTRAIT, about: '' }],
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

/** A new story with the same people, which goes on from each ending of this one. */
export function nextPartOf(story: CreatedStory, slug: string, copy: BlankCopy): CreatedStory {
  const { cover, cast, meters, words, rules, effects, genre, mood, adult, locale } = story
  const part = (story.follows?.part ?? 1) + 1
  const blank = blankStory(locale, copy)
  const place = story.scenes.at(-1)?.backdrop ?? DEFAULT_BACKDROP
  return {
    ...blank,
    cast,
    meters: meters.length > 0 ? meters : blank.meters,
    words,
    rules,
    remix: story.remix,
    ...(cover && { cover }),
    ...(effects && { effects }),
    ...(genre && { genre }),
    ...(mood && { mood }),
    ...(adult && { adult }),
    scenes: blank.scenes.map((scene) => ({ ...scene, backdrop: place })),
    endings: meters[0]
      ? blank.endings.map(({ when, ...ending }) => ({
          ...ending,
          ...(when && {
            when: { ...when, meters: [{ id: meters[0]?.id ?? '', min: meters[0]?.goal }] },
          }),
        }))
      : blank.endings,
    follows: {
      story: slug,
      title: story.title,
      part: Math.min(part, CREATED_STORY_LIMITS.parts),
      openings: [
        ...story.endings.map(({ id, title }) => ({ ending: id, title, lines: [] })),
        { lines: [] },
      ],
    },
  }
}

const withoutClip = ({ clip: _, ...stage }: Staging): Staging => stage
const withoutShow = ({ show: _, ...stage }: Staging): Staging => stage

function withOwnVoice(member: CreatedStory['cast'][number], own: readonly string[]) {
  const { voice, ...rest } = member
  const cloned = readVoiceName(voice)
  return cloned && !own.includes(cloned) ? rest : member
}

/** The story for somebody else to change: pictures, voices and clips are only lent to the story they were made for. */
export function withoutPicturesOfOthers(story: CreatedStory, own: readonly string[]): CreatedStory {
  const isLent = (asset: string | undefined) => {
    const picture = asset === undefined ? null : readOwnAsset(asset)
    return picture !== null && !own.includes(picture.id)
  }
  const ownClips = own.map(clipName)
  const lines = (all: readonly StoryLine[]) =>
    all.map(({ stage, ...line }) => {
      if (!stage) return line
      const filmed = stage.clip && !ownClips.includes(stage.clip) ? withoutClip(stage) : stage
      return { ...line, stage: isLent(filmed.show) ? withoutShow(filmed) : filmed }
    })
  const { cover, ...rest } = story
  const { backdrop: _, ...plainCover } = cover ?? {}
  const lentThings = [...thingsIn(story), ...(story.items ?? [])].filter(
    ({ asset, phone }) => isLent(asset) || (phone ? picturesOnPhone(phone) : []).some(isLent),
  )
  const kept: CreatedStory = {
    ...rest,
    ...withOpeningLines(story, lines),
    ...(cover && { cover: isLent(cover.backdrop) ? plainCover : cover }),
    cast: story.cast.map((member) =>
      withOwnVoice(
        isLent(member.portrait) ? { ...member, portrait: DEFAULT_PORTRAIT } : member,
        own,
      ),
    ),
    scenes: story.scenes.map((scene) => ({
      ...scene,
      lines: lines(scene.lines),
      ...(isLent(scene.backdrop) && { backdrop: DEFAULT_BACKDROP }),
    })),
    endings: story.endings.map((ending) => ({
      ...ending,
      lines: lines(ending.lines),
      ...(isLent(ending.backdrop) && { backdrop: DEFAULT_BACKDROP }),
    })),
  }
  return lentThings.reduce((left, { id }) => removeItem(id)(removeThing(id)(left)), kept)
}

export const patchEffect =
  (id: string, patch: Partial<OwnEffect>): Edit =>
  (story) => ({ ...story, effects: patchById(story.effects ?? [], id, patch) })

/** The lines that played it go on without it. */
export const removeEffect =
  (id: string): Edit =>
  (story) => {
    const without = ({ stage, ...line }: StoryLine): StoryLine => {
      const { own, ...kept } = stage ?? {}
      const left = own?.filter((effect) => effect.id !== id) ?? []
      const next = { ...kept, ...(left.length > 0 && { own: left }) }
      return { ...line, ...(Object.keys(next).length > 0 && { stage: next }) }
    }
    const inLines = <T extends { lines: StoryLine[] }>(list: readonly T[]) =>
      list.map((item) => ({ ...item, lines: item.lines.map(without) }))
    return {
      ...story,
      effects: story.effects?.filter((effect) => effect.id !== id),
      ...withOpeningLines(story, (lines) => lines.map(without)),
      scenes: inLines(story.scenes),
      endings: inLines(story.endings),
    }
  }
