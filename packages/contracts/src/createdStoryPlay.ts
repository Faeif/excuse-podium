import {
  advanceStory,
  BOND_LIMIT,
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
  isOpen,
  optionsOf,
  type StoryCondition,
  type StoryDeal,
  type StoryOutcome,
  thingsHere,
  thingsIn,
} from './createdStory.ts'
import type { AnswerChallenge } from './interaction.ts'
import { beenFlag, doneFlag, goneFlag } from './item.ts'
import { canTake, type StoryThing } from './thing.ts'

/** Every way through is tried on the creator's own device, so stop before it gets slow. */
const MAX_STATES_TRIED = 20_000
/** Somebody who answers at random may walk around in a story for a long time. */
const MAX_ROUNDS = 20

const nodeFor = (target: string) => (target === FINISH ? FINISH : `s-${target}`)

function toCondition(when: StoryCondition | undefined) {
  if (!when || isOpen(when)) return undefined
  return {
    ...(when.meters.length > 0 && {
      allBonds: when.meters.map(({ id, min, max }) => ({ who: id, min, max })),
    }),
    ...(when.picked.length > 0 && { allFlags: when.picked.map((id) => `p-${id}`) }),
    ...(when.found?.length && { allClues: when.found }),
  }
}

/** A player may look around in a scene or not. Trying every way through has to try both. */
function searchNodes({ id, things = [] }: CreatedScene, wanted: ReadonlySet<string>, next: string) {
  const nodes = things.filter((thing) => wanted.has(thing.id))
  const nodeOf = (index: number) => (nodes[index] ? `f-${id}-${index}` : next)
  return {
    first: nodeOf(0),
    nodes: nodes.map((thing, index) => ({
      id: nodeOf(index),
      kind: 'choice',
      prompt: '?',
      options: [
        { label: '+', effect: { clue: thing.id }, next: nodeOf(index + 1) },
        { label: '-', next: nodeOf(index + 1) },
      ],
    })),
  }
}

/** What it takes to make a deal: whatever the story asks for, the goods, the money, and only once. */
function dealCondition({ id, wants, price, needs }: StoryDeal) {
  const { allBonds = [], allClues = [], ...asked } = toCondition(needs) ?? {}
  const paid = price ? [{ who: price.meter, min: price.amount - BOND_LIMIT, max: undefined }] : []
  const bonds = [...allBonds, ...paid]
  const clues = [...allClues, ...(wants ? [wants] : [])]
  return {
    ...asked,
    ...(bonds.length > 0 && { allBonds: bonds }),
    ...(clues.length > 0 && { allClues: clues }),
    noFlags: [doneFlag(id), ...(wants ? [goneFlag(wants)] : [])],
  }
}

function dealNode(deal: StoryDeal, here: string, goTo: (scene: string) => string) {
  const { id, who, wants, price, gives, byTalk, change = {}, reply, next } = deal
  const paid = price && { [price.meter]: (change[price.meter] ?? 0) - price.amount }
  return {
    id,
    who,
    wants,
    price,
    gives,
    byTalk,
    needs: dealCondition(deal),
    reply,
    effect: {
      bond: { ...change, ...paid },
      clue: gives,
      flags: [doneFlag(id), ...(wants ? [goneFlag(wants)] : [])],
    },
    next: next ? goTo(next) : here,
  }
}

/** Somebody who tries every way through also uses every tool on everything. */
const hiddenFinds = (things: readonly StoryThing[], here: string) =>
  things.flatMap(({ hidden }) =>
    hidden
      ? [
          {
            effect: { clue: hidden.gives, flags: [`o-${hidden.gives}`] },
            needs: {
              noFlags: [`o-${hidden.gives}`],
              ...(hidden.with && { allClues: [hidden.with] }),
            },
            next: here,
          },
        ]
      : [],
  )

/** Doors are ways on that only show where they are. */
const doorWays = (things: readonly StoryThing[], goTo: (scene: string) => string) =>
  things.flatMap(({ id, door }) =>
    door
      ? [
          {
            place: `s-${door.to}`,
            door: id,
            ...(door.with && { needs: { allClues: [door.with], noFlags: [goneFlag(door.with)] } }),
            next: goTo(door.to),
          },
        ]
      : [],
  )

interface Remembered {
  /** Where one can walk to from a place on the map. */
  ways: readonly { place: string; needs?: ReturnType<typeof toCondition>; next: string }[]
  tries: boolean
  /** The node a scene is entered through. */
  goTo: (scene: string) => string
  things: readonly StoryThing[]
  picks: ReadonlySet<string>
  /** Things to look for on the way; none while somebody really plays. */
  searches: ReadonlySet<string>
}

function sceneNodes(
  scene: CreatedScene,
  { picks: remembered, searches, ways, tries, goTo, things }: Remembered,
): Record<string, unknown>[] {
  const { id, lines, after } = scene
  const place = `s-${id}`
  const onward = after.kind === 'go' ? goTo(after.next) : `q-${id}`
  const search = searchNodes(scene, searches, onward)
  const isOnMap = ways.some((way) => way.place === place)
  const waysOn = [
    ...(isOnMap ? ways.filter((way) => way.place !== place) : []),
    ...doorWays(things, goTo),
  ]
  const been = isOnMap && !tries ? { effect: { flag: beenFlag(id) } } : {}
  const opening = { id: place, kind: 'scene', place, lines, ...been, next: search.first }
  if (after.kind === 'go') return [opening, ...search.nodes]
  const outcome = ({ change, reply, next }: StoryOutcome, picked?: string) => ({
    effect: {
      bond: change ?? {},
      ...(picked && remembered.has(picked) && { flag: `p-${picked}` }),
    },
    reply,
    next: goTo(next),
  })
  const here = `q-${id}`
  const finds = tries ? hiddenFinds(things, here) : []
  const question = {
    id: here,
    prompt: after.prompt,
    place,
    ...(scene.deals?.length && { deals: scene.deals.map((deal) => dealNode(deal, here, goTo)) }),
    ...(waysOn.length > 0 && { ways: waysOn }),
    ...(finds.length > 0 && { finds }),
  }
  if (after.kind === 'evidence') {
    const matchOptionByItem: Record<string, number> = {}
    const options = after.matches.map((match, idx) => {
      matchOptionByItem[match.itemId] = idx
      return { ...outcome(match.outcome), label: match.itemId, hidden: true as const }
    })
    const wrongOption = options.length
    options.push({ ...outcome(after.wrong), label: 'wrong', hidden: true as const })
    return [
      opening,
      ...search.nodes,
      {
        ...question,
        kind: 'choice',
        options,
        challenge: {
          kind: 'evidence',
          ...(after.targetWho && { targetWho: after.targetWho }),
          matchOptionByItem,
          wrongOption,
        } satisfies AnswerChallenge,
      },
    ]
  }
  if (after.kind === 'input') {
    return [
      opening,
      ...search.nodes,
      {
        ...question,
        kind: 'choice',
        options: [
          { ...outcome(after.correct), label: 'correct', hidden: true as const },
          { ...outcome(after.wrong), label: 'wrong', hidden: true as const },
        ],
        challenge: {
          kind: 'input' as const,
          ...(after.placeholder && { placeholder: after.placeholder }),
          ...(after.hint && { hint: after.hint }),
          caseSensitive: after.caseSensitive,
          accepted: after.accepted,
          maxTries: after.maxTries,
          correctOption: 0,
          wrongOption: 1,
        },
      },
    ]
  }
  if (after.kind === 'slider') {
    const options = after.ranges.map((range, idx) => ({
      ...outcome(range.outcome),
      label: `range-${idx + 1}`,
      hidden: true as const,
    }))
    return [
      opening,
      ...search.nodes,
      {
        ...question,
        kind: 'choice',
        options,
        challenge: {
          kind: 'slider' as const,
          min: after.min,
          max: after.max,
          step: after.step,
          ...(after.unit && { unit: after.unit }),
          ranges: after.ranges.map(({ min, max }, option) => ({ min, max, option })),
        },
      },
    ]
  }
  if (after.kind === 'minigame') {
    const options: ReturnType<typeof outcome>[] & Array<{ label: string; hidden: true }> = []
    let greatOption: number | undefined
    if (after.outcomes.great) {
      greatOption = options.length
      options.push({ ...outcome(after.outcomes.great), label: 'great', hidden: true as const })
    }
    const winOption = options.length
    options.push({ ...outcome(after.outcomes.win), label: 'win', hidden: true as const })
    const loseOption = options.length
    options.push({ ...outcome(after.outcomes.lose), label: 'lose', hidden: true as const })
    return [
      opening,
      ...search.nodes,
      {
        ...question,
        kind: 'choice',
        options,
        challenge: {
          kind: 'minigame' as const,
          widgetId: after.widgetId,
          timerSec: after.timerSec,
          ...(greatOption !== undefined && { greatOption }),
          winOption,
          loseOption,
        },
      },
    ]
  }
  const say = after.say && {
    to: after.say.to,
    ...(after.say.mode && { mode: after.say.mode }),
    ...(after.say.goal && { goal: after.say.goal }),
    ...(after.say.rubric && { rubric: after.say.rubric }),
    ...(after.say.outcomes && {
      outcomes: after.say.outcomes.map(({ id: oid, label, when, isDefault, ...rest }) => ({
        ...outcome(rest),
        id: oid,
        label,
        when,
        ...(isDefault && { isDefault }),
      })),
    }),
    believed: outcome(after.say.believed),
    doubted: outcome(after.say.doubted),
  }
  const compiledOptions: Array<
    ReturnType<typeof outcome> & {
      label: string
      tone?: (typeof after.options)[number]['tone']
      needs?: ReturnType<typeof toCondition>
      watchers?: string[]
      hidden?: true
    }
  > = after.options.map(({ label, tone, needs, watchers, ...option }) => ({
    ...outcome(option, option.id),
    label,
    tone,
    needs: toCondition(needs),
    ...(watchers?.length && { watchers }),
  }))
  let timeoutOption: number | undefined
  if (after.timeoutNext) {
    timeoutOption = compiledOptions.length
    compiledOptions.push({
      ...outcome({ next: after.timeoutNext }),
      label: 'timeout',
      hidden: true as const,
    })
  }
  return [
    opening,
    ...search.nodes,
    compiledOptions.length === 0 && say
      ? { ...question, ...say, kind: 'speak' }
      : {
          ...question,
          kind: 'choice',
          options: compiledOptions,
          ...(after.timerSec && { timerSec: after.timerSec }),
          ...(timeoutOption !== undefined && { timeoutOption }),
          say,
        },
  ]
}

const endingNode = ({ id, lines }: CreatedEnding) => (lines.length > 0 ? `x-${id}` : `e-${id}`)

function endingNodes(ending: CreatedEnding, lastBackdrop: string) {
  const { id, title, text, tone, lines, keepsake } = ending
  const place = `x-${id}`
  return {
    place: { id: place, name: title, backdrop: ending.backdrop ?? lastBackdrop },
    nodes: [
      ...(lines.length > 0 ? [{ id: place, kind: 'scene', place, lines, next: `e-${id}` }] : []),
      { id: `e-${id}`, kind: 'ending', tone, title, text, ...(keepsake && { keepsake }) },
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

/** Coming back to a place, one does not hear the same story again. */
const wayNode = ({ id, after }: CreatedScene) => ({
  id: `w-${id}`,
  kind: 'gate',
  routes: after.kind === 'ask' ? [{ when: { flag: beenFlag(id) }, next: `q-${id}` }] : [],
  otherwise: `s-${id}`,
})

/** Turns a story without problems into the graph every story is played from. `tries` is for playing it without a player. */
export function compileCreatedStory(story: CreatedStory, tries = false): StoryGraph {
  const { title, scenes, endings, cast, meters, items = [], map = [] } = story
  const visited = scenes.filter(({ id }) => map.some((place) => place.scene === id))
  const conditions = [
    ...endings.map(({ when }) => when),
    ...scenes.flatMap(optionsOf).map(({ needs }) => needs),
    ...scenes.flatMap(({ deals = [] }) => deals).map(({ needs }) => needs),
    ...map.map(({ needs }) => needs),
  ]
  const used = [
    ...conditions.flatMap((when) => when?.found ?? []),
    ...scenes.flatMap(({ deals = [] }) => deals).flatMap(({ wants }) => wants ?? []),
    ...thingsIn(story).flatMap(({ hidden, door }) =>
      [hidden?.with, door?.with].flatMap((id) => id ?? []),
    ),
  ]
  const goTo = (scene: string) =>
    !tries && visited.some(({ id }) => id === scene) ? `w-${scene}` : nodeFor(scene)
  const remembered = {
    tries,
    goTo,
    ways: map.map(({ scene, needs }) => ({
      place: `s-${scene}`,
      needs: toCondition(needs),
      next: goTo(scene),
    })),
    picks: new Set(conditions.flatMap((when) => when?.picked ?? [])),
    searches: new Set(tries ? used : []),
  }
  const finales = endings.map((ending) => endingNodes(ending, scenes.at(-1)?.backdrop ?? ''))
  return StoryGraph.parse({
    id: 'created',
    title,
    ...(story.theme && { theme: story.theme }),
    cast: cast.map(({ id, name, portrait, visual, voice, about, secret }) => ({
      id,
      name,
      want: about,
      ...(secret ? { secret } : {}),
      bond: 0,
      ...(portrait ? { portrait } : {}),
      ...(visual ? { visual } : {}),
      ...(voice ? { voice } : {}),
    })),
    places: [
      ...scenes.map((scene) => ({
        id: `s-${scene.id}`,
        name: scene.name || title,
        backdrop: scene.backdrop,
        ...(scene.stageVisual && { stageVisual: scene.stageVisual }),
        things: thingsHere(story, scene),
        ...(scene.dark && { dark: true }),
      })),
      ...finales.map(({ place }) => place),
    ],
    meters,
    clues: [...thingsIn(story).filter(canTake), ...items].map(({ id, name }) => ({
      id,
      text: name || id,
    })),
    ...(items.length > 0 && { items }),
    start: `s-${scenes[0]?.id}`,
    nodes: [
      ...scenes.flatMap((scene) =>
        sceneNodes(scene, { ...remembered, things: thingsHere(story, scene) ?? [] }),
      ),
      ...(tries ? [] : visited.map(wayNode)),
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

/** Neither reading nor looking around is a decision. */
const QUIET = new Set<string>(['next', 'find'])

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
  const graph = compileCreatedStory(story, true)
  const reached = new Map<string, number>()
  const total = { lines: 0, choices: 0 }
  for (let run = 0; run < runs; run++) {
    let state = startStory(graph)
    let node = findNode(graph, state.nodeId)
    for (
      let steps = 0;
      node.kind !== 'ending' && steps < graph.nodes.length * MAX_ROUNDS;
      steps++
    ) {
      const inputs = possibleInputs(node, state)
      const input = inputs[Math.floor(random() * inputs.length)]
      if (!input) break
      if ('lines' in node) total.lines += node.lines.length
      if (!QUIET.has(input.kind) && !node.id.startsWith('f-')) total.choices++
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
    const { errors, endings } = checkStory(compileCreatedStory(story, true), maxStates)
    if (errors.some((error) => !error.startsWith('never reached')))
      throw new Error(errors.join('; '))
    return story.endings.map(({ id }) => id).filter((id) => !endings.includes(`e-${id}`))
  } catch (error) {
    if (error instanceof TooManyStatesError) return null
    throw error
  }
}
