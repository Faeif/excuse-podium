import {
  type CreatedEnding,
  type CreatedScene,
  type CreatedStory,
  FINISH,
  optionsOf,
  type StoryCondition,
  type StoryOutcome,
} from './createdStory.ts'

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
  'unknown-name',
  'same-name',
] as const
/** `at` is the scene, ending or character to fix, or `story` for the story itself. */
export interface StoryProblem {
  code: (typeof STORY_PROBLEMS)[number]
  at: string
}

type Way = StoryOutcome & { needs?: StoryCondition | undefined }

function waysOut(scene: CreatedScene): Way[] {
  const { after } = scene
  if (after.kind === 'go') return [after]
  return [...after.options, ...(after.say ? [after.say.believed, after.say.doubted] : [])]
}
const targetsOf = (scene: CreatedScene) => waysOut(scene).map(({ next }) => next)

/** Every line heard in a scene, the immediate replies included. */
const heardIn = (scene: CreatedScene) => [
  ...scene.lines,
  ...waysOut(scene).flatMap(({ reply }) => reply ?? []),
]

function reachable(from: readonly string[], step: (id: string) => readonly string[]) {
  const seen = new Set(from)
  for (const id of seen) for (const next of step(id)) seen.add(next)
  return seen
}

function sceneProblems(story: CreatedStory): StoryProblem[] {
  const byId = new Map(story.scenes.map((scene) => [scene.id, scene]))
  const next = (id: string) => {
    const scene = byId.get(id)
    return scene ? targetsOf(scene) : []
  }
  const goesTo = (id: string) => {
    const after = byId.get(id)?.after
    return after?.kind === 'go' ? [after.next] : []
  }
  const visited = reachable([story.scenes[0]?.id ?? FINISH], next)
  return story.scenes.flatMap((scene) => {
    const { id, after } = scene
    const targets = targetsOf(scene)
    const found: StoryProblem['code'][] = []
    if (heardIn(scene).some(({ say }) => !say)) found.push('empty-text')
    if (after.kind === 'ask') {
      const { options, say, prompt } = after
      if (!prompt || options.some(({ label }) => !label)) found.push('empty-text')
      if (options.length === 1 || (options.length === 0 && !say)) found.push('needs-answers')
      else if (!say && options.every(({ needs }) => needs)) found.push('all-locked')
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
  const knows = (when: StoryCondition | undefined) =>
    !when ||
    (when.meters.every(({ id }) => meters.has(id)) && when.picked.every((id) => picks.has(id)))
  const speaks = (lines: CreatedScene['lines']) =>
    lines.every(({ who }) => who === undefined || cast.has(who))
  const isFine = (scene: CreatedScene) =>
    speaks(heardIn(scene)) &&
    waysOut(scene).every(
      ({ change = {}, needs }) => Object.keys(change).every((id) => meters.has(id)) && knows(needs),
    ) &&
    (scene.after.kind === 'go' ||
      !scene.after.say ||
      (scene.after.say.to !== 'you' && cast.has(scene.after.say.to)))
  return [
    ...story.scenes.filter((scene) => !isFine(scene)),
    ...story.endings.filter((ending) => !speaks(ending.lines) || !knows(ending.when)),
  ].map(({ id }) => ({ code: 'unknown-name', at: id }))
}

function repeatedNames(story: CreatedStory): StoryProblem[] {
  const { cast, meters, scenes, endings } = story
  const groups = [[...cast, ...meters], scenes, endings, scenes.flatMap(optionsOf)]
  return groups.flatMap((group) => {
    const ids = group.map(({ id }) => id)
    const repeated = ids.filter((id, i) => ids.indexOf(id) !== i || id === FINISH || id === 'you')
    return [...new Set(repeated)].map((at) => ({ code: 'same-name' as const, at }))
  })
}

function endingProblems({ endings }: CreatedStory): StoryProblem[] {
  const last = endings.length - 1
  const isOpen = ({ when }: CreatedEnding) => !when || when.meters.length + when.picked.length === 0
  return endings.flatMap((ending, i): StoryProblem[] => [
    ...(ending.title && ending.text && ending.lines.every(({ say }) => say)
      ? []
      : [{ code: 'empty-text' as const, at: ending.id }]),
    ...(i === last && !isOpen(ending) ? [{ code: 'needs-fallback' as const, at: ending.id }] : []),
  ])
}

/** What has to be fixed before anyone else can play the story. Fast enough to run on every edit. */
export function findStoryProblems(story: CreatedStory): StoryProblem[] {
  const { cast, meters, words, rules, scenes } = story
  const hasTalk = scenes.some(({ after }) => after.kind === 'ask' && after.say)
  return [
    ...(story.title && story.tagline && [...words.must, ...words.banned].every(Boolean)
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
    ...sceneProblems(story),
    ...endingProblems(story),
  ]
}
