import {
  advanceStory,
  checkStory,
  findNode,
  possibleInputs,
  StoryGraph,
  startStory,
  TooManyStatesError,
} from './branchingStory.ts'
import {
  type CreatedEnding,
  type CreatedScene,
  type CreatedStory,
  FINISH,
  optionsOf,
  type StoryCondition,
  type StoryOutcome,
} from './createdStory.ts'

/** Every way through is tried on the creator's own device, so stop before it gets slow. */
const MAX_STATES_TRIED = 20_000

const nodeFor = (target: string) => (target === FINISH ? FINISH : `s-${target}`)

function toCondition(when: StoryCondition | undefined) {
  if (!when || when.meters.length + when.picked.length === 0) return undefined
  return {
    ...(when.meters.length > 0 && {
      allBonds: when.meters.map(({ id, min, max }) => ({ who: id, min, max })),
    }),
    ...(when.picked.length > 0 && { allFlags: when.picked.map((id) => `p-${id}`) }),
  }
}

function sceneNodes(scene: CreatedScene, remembered: ReadonlySet<string>) {
  const { id, lines, after } = scene
  const place = `s-${id}`
  const opening = { id: place, kind: 'scene', place, lines }
  if (after.kind === 'go') return [{ ...opening, next: nodeFor(after.next) }]
  const outcome = ({ change, reply, next }: StoryOutcome, picked?: string) => ({
    effect: {
      bond: change ?? {},
      ...(picked && remembered.has(picked) && { flag: `p-${picked}` }),
    },
    reply,
    next: nodeFor(next),
  })
  const say = after.say && {
    to: after.say.to,
    believed: outcome(after.say.believed),
    doubted: outcome(after.say.doubted),
  }
  const question = { id: `q-${id}`, prompt: after.prompt, place }
  return [
    { ...opening, next: question.id },
    after.options.length === 0
      ? { ...question, ...say, kind: 'speak' }
      : {
          ...question,
          kind: 'choice',
          options: after.options.map(({ label, tone, needs, ...option }) => ({
            ...outcome(option, option.id),
            label,
            tone,
            needs: toCondition(needs),
          })),
          say,
        },
  ]
}

const endingNode = ({ id, lines }: CreatedEnding) => (lines.length > 0 ? `x-${id}` : `e-${id}`)

function endingNodes(ending: CreatedEnding, lastBackdrop: string) {
  const { id, title, text, tone, lines } = ending
  const place = `x-${id}`
  return {
    place: { id: place, name: title, backdrop: ending.backdrop ?? lastBackdrop },
    nodes: [
      ...(lines.length > 0 ? [{ id: place, kind: 'scene', place, lines, next: `e-${id}` }] : []),
      { id: `e-${id}`, kind: 'ending', tone, title, text },
    ],
  }
}

/** Endings are tried in order; the first one without conditions always fits. */
function finishGate(endings: readonly CreatedEnding[]) {
  const tried = endings.map((ending) => ({
    when: toCondition(ending.when),
    next: endingNode(ending),
  }))
  const open = tried.findIndex(({ when }) => !when)
  const last = open < 0 ? tried.length - 1 : open
  const otherwise = tried[last]?.next
  return { id: FINISH, kind: 'gate', routes: tried.slice(0, last), otherwise }
}

/** Turns a story without problems into the graph every story is played from. */
export function compileCreatedStory(story: CreatedStory): StoryGraph {
  const { title, scenes, endings, cast, meters } = story
  const conditions = [
    ...endings.map(({ when }) => when),
    ...scenes.flatMap(optionsOf).map(({ needs }) => needs),
  ]
  const remembered = new Set(conditions.flatMap((when) => when?.picked ?? []))
  const finales = endings.map((ending) => endingNodes(ending, scenes.at(-1)?.backdrop ?? ''))
  return StoryGraph.parse({
    id: 'created',
    title,
    cast: cast.map(({ about, ...member }) => ({ ...member, want: about, bond: 0 })),
    places: [
      ...scenes.map(({ id, name, backdrop }) => ({ id: `s-${id}`, name: name || title, backdrop })),
      ...finales.map(({ place }) => place),
    ],
    meters,
    clues: [],
    start: `s-${scenes[0]?.id}`,
    nodes: [
      ...scenes.flatMap((scene) => sceneNodes(scene, remembered)),
      finishGate(endings),
      ...finales.flatMap(({ nodes }) => nodes),
    ],
  })
}

/** One question on its own, so an excuse can be tried before the rest is written. */
export function storyAround(story: CreatedStory, sceneId: string): CreatedStory | null {
  const scene = story.scenes.find(({ id }) => id === sceneId)
  if (scene?.after.kind !== 'ask' || !scene.after.say) return null
  const { say } = scene.after
  const finish = (outcome: StoryOutcome) => ({ ...outcome, next: FINISH })
  const after = {
    ...scene.after,
    options: [],
    say: { ...say, believed: finish(say.believed), doubted: finish(say.doubted) },
  }
  return {
    ...story,
    title: '-',
    tagline: '-',
    scenes: [{ ...scene, after }],
    endings: [{ id: 'end', title: '-', text: '-', tone: 'good', lines: [] }],
  }
}

export interface PlayTest {
  runs: number
  /** Per ending, how many of a hundred players who answer at random get it. */
  endings: { id: string; title: string; share: number }[]
  /** What an average player reads and decides on the way. */
  lines: number
  choices: number
}

/** Plays a finished story many times with random answers. `random` gives numbers from 0 to 1. */
export function playTest(story: CreatedStory, runs = 400, random = Math.random): PlayTest {
  const graph = compileCreatedStory(story)
  const reached = new Map<string, number>()
  const total = { lines: 0, choices: 0 }
  for (let run = 0; run < runs; run++) {
    let state = startStory(graph)
    let node = findNode(graph, state.nodeId)
    for (let steps = 0; node.kind !== 'ending' && steps < graph.nodes.length * 2; steps++) {
      const inputs = possibleInputs(node, state)
      const input = inputs[Math.floor(random() * inputs.length)]
      if (!input) break
      if ('lines' in node) total.lines += node.lines.length
      if (input.kind !== 'next') total.choices++
      state = advanceStory(graph, state, input)
      node = findNode(graph, state.nodeId)
    }
    reached.set(node.id, (reached.get(node.id) ?? 0) + 1)
  }
  return {
    runs,
    endings: story.endings.map(({ id, title }) => ({
      id,
      title,
      share: Math.round(((reached.get(`e-${id}`) ?? 0) / runs) * 100),
    })),
    lines: Math.round(total.lines / runs),
    choices: Math.round(total.choices / runs),
  }
}

/** Endings no playthrough can get to, or null when the story is too big to try every way. */
export function unreachedEndings(
  story: CreatedStory,
  maxStates = MAX_STATES_TRIED,
): string[] | null {
  try {
    const { errors, endings } = checkStory(compileCreatedStory(story), maxStates)
    if (errors.some((error) => !error.startsWith('never reached')))
      throw new Error(errors.join('; '))
    return story.endings.map(({ id }) => id).filter((id) => !endings.includes(`e-${id}`))
  } catch (error) {
    if (error instanceof TooManyStatesError) return null
    throw error
  }
}
