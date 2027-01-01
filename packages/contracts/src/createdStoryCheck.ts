import {
  type CreatedScene,
  type CreatedStory,
  FINISH,
  isOpen,
  openingsOf,
  optionsOf,
  outcomesOfAfter,
  type StoryCondition,
  type StoryDeal,
  type StoryOutcome,
  thingsIn,
} from './createdStory.ts'
import { LIE } from './oldLie.ts'
import { canExamine, canTake, givesLight } from './thing.ts'

export const STORY_PROBLEMS = [
  'empty-text',
  'missing-target',
  'never-reached',
  'no-way-out',
  'endless-loop',
  'needs-answers',
  'all-locked',
  'needs-fallback',
  'needs-words',
  'nothing-to-find',
  'unknown-name',
  'same-name',
  'lie-not-told',
  'no-light',
] as const
/** `at` is the scene, ending or character to fix, or `story` for the story itself. */
export interface StoryProblem {
  code: (typeof STORY_PROBLEMS)[number]
  at: string
}

type Way = StoryOutcome & { needs?: StoryCondition | undefined }

function waysOut(scene: CreatedScene): Way[] {
  return outcomesOfAfter(scene.after)
}
const dealsIn = ({ deals = [] }: CreatedScene): readonly StoryDeal[] => deals
const doorsIn = ({ things = [] }: CreatedScene) => things.flatMap(({ door }) => door ?? [])
const targetsOf = (scene: CreatedScene) => [
  ...waysOut(scene).map(({ next }) => next),
  ...dealsIn(scene).flatMap(({ next }) => next ?? []),
  ...doorsIn(scene).map(({ to }) => to),
]

/** Every line heard in a scene, the immediate replies included. */
const heardIn = (scene: CreatedScene) => [
  ...scene.lines,
  ...waysOut(scene).flatMap(({ reply }) => reply ?? []),
  ...dealsIn(scene).flatMap(({ reply }) => reply ?? []),
]

function reachable(from: readonly string[], step: (id: string) => readonly string[]) {
  const seen = new Set(from)
  for (const id of seen) for (const next of step(id)) seen.add(next)
  return seen
}

function sceneProblems(story: CreatedStory): StoryProblem[] {
  const byId = new Map(story.scenes.map((scene) => [scene.id, scene]))
  const onMap = (story.map ?? []).map(({ scene }) => scene)
  const next = (id: string) => {
    const scene = byId.get(id)
    return scene ? [...targetsOf(scene), ...(onMap.includes(id) ? onMap : [])] : []
  }
  const goesTo = (id: string) => {
    const after = byId.get(id)?.after
    return after?.kind === 'go' ? [after.next] : []
  }
  const visited = reachable([story.scenes[0]?.id ?? FINISH], next)
  const conditions = [
    ...story.scenes.flatMap(optionsOf).map(({ needs }) => needs),
    ...story.endings.map(({ when }) => when),
    ...story.scenes.flatMap(dealsIn).map(({ needs }) => needs),
    ...(story.map ?? []).map(({ needs }) => needs),
  ]
  const wanted = new Set([
    ...conditions.flatMap((when) => when?.found ?? []),
    ...story.scenes.flatMap(dealsIn).flatMap(({ wants }) => wants ?? []),
    ...thingsIn(story).flatMap(({ hidden }) => hidden?.with ?? []),
    ...story.scenes.flatMap(doorsIn).flatMap((door) => door.with ?? []),
  ])
  const hasLight = [...thingsIn(story), ...(story.items ?? [])].some(givesLight)
  return story.scenes.flatMap((scene) => {
    const { id, after } = scene
    const targets = targetsOf(scene)
    const found: StoryProblem['code'][] = []
    if (heardIn(scene).some(({ say }) => !say)) found.push('empty-text')
    if (scene.things?.some((thing) => canExamine(thing) && !thing.name)) found.push('empty-text')
    if (scene.things?.some((thing) => wanted.has(thing.id) && !canTake(thing)))
      found.push('nothing-to-find')
    if (scene.dark && !hasLight) found.push('no-light')
    // Nobody can look around in a scene that runs on by itself.
    if (after.kind === 'go' && doorsIn(scene).length > 0) found.push('needs-answers')
    if (after.kind === 'ask') {
      const { options, say, prompt } = after
      if (!prompt || options.some(({ label }) => !label)) found.push('empty-text')
      const canWalkOn = (onMap.length > 1 && onMap.includes(id)) || doorsIn(scene).length > 0
      if (canWalkOn) {
        // Walking on is an answer too.
      } else if (options.length === 1 || (options.length === 0 && !say)) found.push('needs-answers')
      else if (!say && options.every(({ needs }) => needs)) found.push('all-locked')
    } else if (after.kind !== 'go') {
      if (!after.prompt) found.push('empty-text')
    }
    if (targets.some((target) => target !== FINISH && !byId.has(target))) {
      found.push('missing-target')
    } else {
      if (reachable(goesTo(id), goesTo).has(id)) found.push('endless-loop')
      if (targets.length > 0 && !reachable([id], next).has(FINISH)) found.push('no-way-out')
    }
    if (!visited.has(id)) found.push('never-reached')
    return [...new Set(found)].map((code) => ({ code, at: id }))
  })
}

function unknownNames(story: CreatedStory): StoryProblem[] {
  const cast = new Set(['you', ...story.cast.map(({ id }) => id)])
  const meters = new Set(story.meters.map(({ id }) => id))
  const picks = new Set(story.scenes.flatMap(optionsOf).map(({ id }) => id))
  const things = new Set([...thingsIn(story), ...(story.items ?? [])].map(({ id }) => id))
  const isKnown = (id: string | undefined) => id === undefined || things.has(id)
  const knows = (when: StoryCondition | undefined) =>
    !when ||
    (when.meters.every(({ id }) => meters.has(id)) &&
      when.picked.every((id) => picks.has(id)) &&
      (when.found ?? []).every((id) => things.has(id)))
  const speaks = (lines: CreatedScene['lines']) =>
    lines.every(({ who }) => who === undefined || cast.has(who))
  const isFine = (scene: CreatedScene) =>
    speaks(heardIn(scene)) &&
    dealsIn(scene).every(
      ({ who, wants, gives, price, change = {}, needs }) =>
        who !== 'you' &&
        cast.has(who) &&
        isKnown(wants) &&
        isKnown(gives) &&
        (!price || meters.has(price.meter)) &&
        Object.keys(change).every((id) => meters.has(id)) &&
        knows(needs),
    ) &&
    (scene.things ?? []).every(
      ({ hidden, door }) => isKnown(hidden?.with) && isKnown(hidden?.gives) && isKnown(door?.with),
    ) &&
    waysOut(scene).every(
      ({ change = {}, needs }) => Object.keys(change).every((id) => meters.has(id)) && knows(needs),
    ) &&
    (scene.after.kind !== 'ask' ||
      !scene.after.say ||
      (scene.after.say.to !== 'you' && cast.has(scene.after.say.to))) &&
    (scene.after.kind !== 'evidence' ||
      ((!scene.after.targetWho ||
        (scene.after.targetWho !== 'you' && cast.has(scene.after.targetWho))) &&
        scene.after.matches.every(({ itemId }) => things.has(itemId))))
  return [
    ...(story.helper === 'you' || (story.helper && !cast.has(story.helper))
      ? [{ id: 'story' }]
      : []),
    ...(story.oldLies ?? []).filter(({ who }) => who === 'you' || !cast.has(who)),
    ...story.scenes.filter((scene) => !isFine(scene)),
    ...story.endings.filter((ending) => !speaks(ending.lines) || !knows(ending.when)),
    ...openingsOf(story)
      .filter(({ lines }) => !speaks(lines))
      .map(() => ({ id: 'story' })),
    ...(story.map ?? [])
      .filter(({ scene, needs }) => !story.scenes.some(({ id }) => id === scene) || !knows(needs))
      .map(({ scene }) => ({ id: scene })),
  ].map(({ id }) => ({ code: 'unknown-name', at: id }))
}

function repeatedNames(story: CreatedStory): StoryProblem[] {
  const { cast, meters, scenes, endings } = story
  const groups = [
    [...cast, ...meters],
    scenes,
    endings,
    scenes.flatMap(optionsOf),
    [...thingsIn(story), ...(story.items ?? [])],
    scenes.flatMap(dealsIn),
  ]
  return groups.flatMap((group) => {
    const ids = group.map(({ id }) => id)
    const repeated = ids.filter((id, i) => ids.indexOf(id) !== i || id === FINISH || id === 'you')
    return [...new Set(repeated)].map((at) => ({ code: 'same-name' as const, at }))
  })
}

function endingProblems({ endings }: CreatedStory): StoryProblem[] {
  const last = endings.length - 1
  return endings.flatMap((ending, i): StoryProblem[] => [
    ...(ending.title && ending.text && ending.lines.every(({ say }) => say)
      ? []
      : [{ code: 'empty-text' as const, at: ending.id }]),
    ...(i === last && !isOpen(ending.when)
      ? [{ code: 'needs-fallback' as const, at: ending.id }]
      : []),
  ])
}

/** Every item needs a name and some way into the player's hands. */
function itemProblems(story: CreatedStory): StoryProblem[] {
  const given = new Set([
    ...story.scenes.flatMap(dealsIn).flatMap(({ gives }) => gives ?? []),
    ...thingsIn(story).flatMap(({ hidden, action }) => [
      ...(hidden?.gives ? [hidden.gives] : []),
      ...(action?.gives ? [action.gives] : []),
    ]),
    ...(story.items ?? []).flatMap(({ action }) => (action?.gives ? [action.gives] : [])),
  ])
  return (story.items ?? []).flatMap(({ id, name }): StoryProblem[] => [
    ...(name ? [] : [{ code: 'empty-text' as const, at: id }]),
    ...(given.has(id) ? [] : [{ code: 'nothing-to-find' as const, at: id }]),
  ])
}

/** A line can only quote what the player was asked, and they answer before the first question, not before the curtain. */
function earlyLies(story: CreatedStory): StoryProblem[] {
  const isAsked = story.oldLies?.some(({ ask, ideas }) => ask && ideas.some(Boolean))
  const opening = new Set<string>()
  for (let at = story.scenes[0]; at && !opening.has(at.id); ) {
    opening.add(at.id)
    const { after } = at
    if (after.kind !== 'go') break
    at = story.scenes.find(({ id }) => id === after.next)
  }
  const quotes = (texts: readonly (string | undefined)[]) =>
    texts.some((text) => text?.includes(LIE))
  const wordsOf = (scene: CreatedScene) =>
    scene.after.kind === 'ask'
      ? [scene.after.prompt, ...scene.after.options.map(({ label }) => label)]
      : []
  return [
    ...story.scenes.filter((scene) => {
      const first = quotes([...scene.lines.map(({ say }) => say), ...wordsOf(scene)])
      // Who comes from the part before has told something already.
      return isAsked
        ? !story.follows && opening.has(scene.id) && first
        : quotes(heardIn(scene).map(({ say }) => say))
    }),
    ...(isAsked
      ? []
      : [
          ...story.endings.filter(({ text, lines }) =>
            quotes([text, ...lines.map(({ say }) => say)]),
          ),
          ...openingsOf(story)
            // After a known ending, what the player said in the part before is known too.
            .filter(({ ending, lines }) => !ending && quotes(lines.map(({ say }) => say)))
            .map(() => ({ id: 'story' })),
        ]),
  ].map(({ id }) => ({ code: 'lie-not-told' as const, at: id }))
}

/** What has to be fixed before anyone else can play the story. Fast enough to run on every edit. */
export function findStoryProblems(story: CreatedStory): StoryProblem[] {
  const { cast, meters, words, rules, scenes } = story
  const isSoul = Boolean(story.presentation?.isSoulOnly || story.format === 'chat-rp')
  if (isSoul) {
    const lead = cast[0]
    const hasOpening = Boolean(
      story.soulConfig?.openingScenes?.some((o) => o.greeting.trim().length > 0) ||
        scenes[0]?.lines?.some((l) => l.say.trim().length > 0) ||
        story.tagline.trim().length > 0,
    )
    const hasIdentity = Boolean(
      story.soulConfig?.description?.trim() ||
        story.soulConfig?.bio?.trim() ||
        lead?.about?.trim() ||
        story.synopsis?.trim(),
    )
    return [
      ...(story.title.trim() && hasOpening && hasIdentity
        ? []
        : [{ code: 'empty-text' as const, at: 'story' }]),
      ...(!lead?.name.trim() ? [{ code: 'empty-text' as const, at: lead?.id ?? 'story' }] : []),
      ...repeatedNames(story),
    ]
  }
  const hasTalk = scenes.some(({ after }) => after.kind === 'ask' && after.say)
  return [
    ...(story.title &&
    story.tagline &&
    [...words.must, ...words.banned].every(Boolean) &&
    openingsOf(story).every(({ lines }) => lines.every(({ say }) => say))
      ? []
      : [{ code: 'empty-text' as const, at: 'story' }]),
    ...cast
      .filter(({ name, about }) => !name || !about)
      .map(({ id }) => ({ code: 'empty-text' as const, at: id })),
    ...meters
      .filter(({ label }) => !label)
      .map(({ id }) => ({ code: 'empty-text' as const, at: id })),
    ...(hasTalk && rules.judge === 'words' && words.must.length === 0
      ? [{ code: 'needs-words' as const, at: 'story' }]
      : []),
    ...repeatedNames(story),
    ...unknownNames(story),
    ...earlyLies(story),
    ...sceneProblems(story),
    ...itemProblems(story),
    ...endingProblems(story),
  ]
}
