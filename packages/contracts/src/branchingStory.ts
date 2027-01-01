import { z } from 'zod'
import { ActorVisual, StageVisual } from './actorVisual.ts'
import { AnswerChallenge, INTERACTION_LIMITS, TALK_MODES } from './interaction.ts'
import { ITEM_LIMITS, StoryItem } from './item.ts'
import { cleanSingleLineText } from './player.ts'
import { AssetId, Slug } from './scenario.ts'
import { AnswerTone, Staging } from './staging.ts'
import { EndingKeepsake } from './storyExtras.ts'
import { StoryTheme } from './storyTheme.ts'
import { StoryThing, THING_LIMITS } from './thing.ts'
import { CastPose } from './turn.ts'

export const BOND_LIMIT = 10
const MAX_STATES_CHECKED = 200_000

const Line = cleanSingleLineText(1, 1000)
const Label = cleanSingleLineText(1, 100)
const Bond = z.number().int().min(-BOND_LIMIT).max(BOND_LIMIT)

const BondRange = z.object({ who: Slug, min: Bond.optional(), max: Bond.optional() }).strict()

const Condition = z
  .object({
    bond: BondRange.optional(),
    allBonds: z.array(BondRange).min(1).max(5).optional(),
    clue: Slug.optional(),
    flag: Slug.optional(),
    notFlag: Slug.optional(),
    allFlags: z.array(Slug).min(1).max(4).optional(),
    noFlags: z.array(Slug).min(1).max(4).optional(),
    allClues: z.array(Slug).min(1).max(4).optional(),
  })
  .strict()
  .refine((when) => Object.keys(when).length > 0, { message: 'empty condition' })
type Condition = z.infer<typeof Condition>

const Effect = z
  .object({
    bond: z.record(Slug, Bond).optional(),
    clue: Slug.optional(),
    flag: Slug.optional(),
    flags: z.array(Slug).max(3).optional(),
  })
  .strict()
type Effect = z.infer<typeof Effect>

/** `who` is a cast id; leave it out for the narrator, or use "you" for the player's character. */
const SpokenLine = z
  .object({
    who: Slug.optional(),
    say: Line,
    pose: CastPose.optional(),
    stage: Staging.optional(),
  })
  .strict()

/** `reply` is what somebody answers right away, before the story goes on. */
const Outcome = z
  .object({ effect: Effect.optional(), reply: SpokenLine.optional(), next: Slug })
  .strict()

const GraphTalkOutcome = Outcome.extend({
  id: Slug,
  label: cleanSingleLineText(1, INTERACTION_LIMITS.outcomeLabel),
  when: cleanSingleLineText(1, INTERACTION_LIMITS.outcomeWhen),
  isDefault: z.literal(true).optional(),
}).strict()

const Excuse = z
  .object({
    to: Slug,
    mode: z.enum(TALK_MODES).optional(),
    goal: cleanSingleLineText(1, INTERACTION_LIMITS.goal).optional(),
    rubric: cleanSingleLineText(1, INTERACTION_LIMITS.rubric).optional(),
    outcomes: z.array(GraphTalkOutcome).min(2).max(INTERACTION_LIMITS.outcomes).optional(),
    believed: Outcome,
    doubted: Outcome,
  })
  .strict()

/** What somebody gives, takes, swaps or sells, and what it takes to get them to. */
const Deal = Outcome.extend({
  id: Slug,
  who: Slug,
  needs: Condition.optional(),
  wants: Slug.optional(),
  gives: Slug.optional(),
  price: z.object({ meter: Slug, amount: z.number().int().positive() }).strict().optional(),
  /** They only hand it over to somebody who talks them into it. */
  byTalk: z.literal(true).optional(),
}).strict()
export type GraphDeal = z.infer<typeof Deal>

/** What a player can do at a question without answering it. */
const Aside = {
  deals: z.array(Deal).max(ITEM_LIMITS.deals).optional(),
  /** Other places they may walk to. */
  ways: z
    .array(
      z
        .object({
          place: Slug,
          /** The thing one goes through; without it, a place on the map. */
          door: Slug.optional(),
          needs: Condition.optional(),
          next: Slug,
        })
        .strict(),
    )
    .max(ITEM_LIMITS.map + THING_LIMITS.inScene)
    .optional(),
  /** Hidden things, only for playing a story without a player. */
  finds: z
    .array(Outcome.extend({ needs: Condition.optional() }).strict())
    .max(THING_LIMITS.inScene)
    .optional(),
}

/** What a meter is about, so that a player sees it before reading its name. */
export const METER_LOOKS = [
  'heart',
  'trust',
  'laugh',
  'calm',
  'anger',
  'fear',
  'secret',
  'rumour',
  'crowd',
  'money',
  'time',
  'clue',
  'courage',
  'team',
  'skill',
] as const
export type MeterLook = (typeof METER_LOOKS)[number]

/** How a meter shows itself: a picture, and one line on what makes it rise. */
export const MeterFace = {
  look: z.enum(METER_LOOKS).optional(),
  about: cleanSingleLineText(0, 90).optional(),
}

const Act = z.number().int().min(1).max(8).optional()

/** Where the player stands while deciding; without it, the scene of the same act. */
const Place = Slug.optional()

export const StoryNode = z.discriminatedUnion('kind', [
  z
    .object({
      id: Slug,
      kind: z.literal('scene'),
      place: Slug,
      act: Act,
      lines: z.array(SpokenLine).min(1).max(80),
      effect: Effect.optional(),
      next: Slug,
    })
    .strict(),
  z
    .object({
      id: Slug,
      kind: z.literal('chat'),
      with: Slug,
      lines: z.array(SpokenLine).min(1).max(80),
      effect: Effect.optional(),
      next: Slug,
    })
    .strict(),
  z
    .object({
      id: Slug,
      kind: z.literal('choice'),
      prompt: Line,
      act: Act,
      place: Place,
      options: z
        .array(
          Outcome.extend({
            label: Label,
            needs: Condition.optional(),
            tone: AnswerTone.optional(),
            watchers: z.array(Slug).max(3).optional(),
            hidden: z.literal(true).optional(),
          }),
        )
        .max(8),
      timerSec: z.number().int().min(5).max(120).optional(),
      timeoutOption: z.number().int().min(0).optional(),
      challenge: AnswerChallenge.optional(),
      ...Aside,
      /** Lets the player answer in their own words instead of picking an option. */
      say: Excuse.optional(),
    })
    .strict(),
  /** The player makes their excuse out loud; whether `to` buys it decides the route. */
  Excuse.extend({
    id: Slug,
    kind: z.literal('speak'),
    prompt: Line,
    act: Act,
    place: Place,
    ...Aside,
  }).strict(),
  z
    .object({
      id: Slug,
      kind: z.literal('gate'),
      routes: z.array(z.object({ when: Condition, next: Slug }).strict()).max(32),
      otherwise: Slug,
    })
    .strict(),
  z
    .object({
      id: Slug,
      kind: z.literal('ending'),
      tone: z.enum(['good', 'bad', 'funny', 'secret']),
      title: Label,
      text: Line,
      keepsake: EndingKeepsake.optional(),
    })
    .strict(),
])
export type StoryNode = z.infer<typeof StoryNode>

export const STORY_GENRES = [
  'school',
  'office',
  'family',
  'romance',
  'mystery',
  'ghost',
  'wedding',
  'time-travel',
  'fantasy',
  'survival',
] as const

/** Everything needed to play a story, whoever wrote it. */
export const StoryGraph = z
  .object({
    id: Slug,
    title: Label,
    theme: StoryTheme.optional(),
    cast: z
      .array(
        z
          .object({
            id: Slug,
            name: Label,
            relation: Label.optional(),
            want: Line,
            secret: Line.optional(),
            bond: Bond,
            portrait: AssetId.optional(),
            visual: ActorVisual.optional(),
            voice: AssetId.optional(),
            meter: z.object({ label: Label, goal: Bond }).strict().optional(),
          })
          .strict(),
      )
      .min(1)
      .max(30),
    places: z
      .array(
        z
          .object({
            id: Slug,
            name: Label,
            backdrop: AssetId,
            stageVisual: StageVisual.optional(),
            things: z.array(StoryThing).max(THING_LIMITS.inScene).optional(),
            dark: z.literal(true).optional(),
          })
          .strict(),
      )
      .min(1)
      .max(160),
    /** Things that rise and fall without belonging to one character. */
    meters: z
      .array(z.object({ id: Slug, label: Label, start: Bond, goal: Bond, ...MeterFace }).strict())
      .max(5)
      .optional(),
    clues: z.array(z.object({ id: Slug, text: Line }).strict()).max(100),
    /** Things that lie nowhere until somebody hands them over or finds them. */
    items: z.array(StoryItem).max(ITEM_LIMITS.inStory).optional(),
    start: Slug,
    nodes: z.array(StoryNode).min(2).max(12_000),
  })
  .strict()
export type StoryGraph = z.infer<typeof StoryGraph>

export const BranchingStory = StoryGraph.extend({
  genre: z.enum(STORY_GENRES),
  hook: Line,
  premise: Line,
  you: z.object({ name: Label, role: Label, goal: Line }).strict(),
}).strict()
export type BranchingStory = z.infer<typeof BranchingStory>

export interface StoryState {
  nodeId: string
  bonds: Readonly<Record<string, number>>
  clues: readonly string[]
  flags: readonly string[]
}

export type StoryInput =
  | { kind: 'next' }
  | { kind: 'choice'; option: number }
  | { kind: 'verdict'; believed: boolean; outcomeId?: string | undefined }
  | { kind: 'deal' | 'way' | 'find'; index: number }

export function findNode(story: StoryGraph, id: string): StoryNode {
  const node = story.nodes.find((item) => item.id === id)
  if (!node) throw new RangeError(`unknown node ${id}`)
  return node
}

const bondRanges = (when: Condition | undefined) => [
  ...(when?.bond ? [when.bond] : []),
  ...(when?.allBonds ?? []),
]

export function meetsCondition(state: StoryState, when: Condition | undefined): boolean {
  if (!when) return true
  for (const { who, min = -BOND_LIMIT, max = BOND_LIMIT } of bondRanges(when)) {
    const bond = state.bonds[who] ?? 0
    if (bond < min || bond > max) return false
  }
  if (when.clue && !state.clues.includes(when.clue)) return false
  if (when.flag && !state.flags.includes(when.flag)) return false
  if (when.allFlags?.some((flag) => !state.flags.includes(flag))) return false
  if (when.noFlags?.some((flag) => state.flags.includes(flag))) return false
  if (when.allClues?.some((clue) => !state.clues.includes(clue))) return false
  return !(when.notFlag && state.flags.includes(when.notFlag))
}

function collect(items: readonly string[], item: string | undefined): readonly string[] {
  return item && !items.includes(item) ? [...items, item].sort() : items
}

function applyEffect(state: StoryState, effect: Effect | undefined): StoryState {
  if (!effect) return state
  const changed = Object.entries(effect.bond ?? {}).map(([who, by]) => {
    const bond = (state.bonds[who] ?? 0) + by
    return [who, Math.max(-BOND_LIMIT, Math.min(BOND_LIMIT, bond))]
  })
  return {
    ...state,
    bonds: { ...state.bonds, ...Object.fromEntries(changed) },
    clues: collect(state.clues, effect.clue),
    flags: (effect.flags ?? []).reduce<readonly string[]>(
      collect,
      collect(state.flags, effect.flag),
    ),
  }
}

/** Moves to a node, passing straight through gates because the player never sees them. */
function enter(story: StoryGraph, state: StoryState, nodeId: string): StoryState {
  let target = findNode(story, nodeId)
  for (let hops = 0; target.kind === 'gate'; hops++) {
    if (hops > story.nodes.length) throw new RangeError(`gates loop at ${target.id}`)
    const route = target.routes.find(({ when }) => meetsCondition(state, when))
    target = findNode(story, route?.next ?? target.otherwise)
  }
  return { ...state, nodeId: target.id }
}

export function startStory(story: StoryGraph): StoryState {
  const bonds = Object.fromEntries([
    ...story.cast.map(({ id, bond }) => [id, bond]),
    ...(story.meters ?? []).map(({ id, start }) => [id, start]),
  ])
  return enter(story, { nodeId: story.start, bonds, clues: [], flags: [] }, story.start)
}

const ASIDES = { deal: 'deals', way: 'ways', find: 'finds' } as const
type AsideKind = keyof typeof ASIDES
type AsideOutcome = z.infer<typeof Outcome> & { needs?: Condition | undefined }
const asidesOf = (node: StoryNode, kind: AsideKind): readonly AsideOutcome[] =>
  node.kind === 'choice' || node.kind === 'speak' ? (node[ASIDES[kind]] ?? []) : []

function outcomeOf(node: StoryNode, state: StoryState, input: StoryInput) {
  if (input.kind === 'deal' || input.kind === 'way' || input.kind === 'find') {
    const aside = asidesOf(node, input.kind)[input.index]
    if (aside && meetsCondition(state, aside.needs)) return aside
  }
  if ((node.kind === 'scene' || node.kind === 'chat') && input.kind === 'next') return node
  if (node.kind === 'speak' && input.kind === 'verdict') {
    if (input.outcomeId && node.outcomes) {
      const matched = node.outcomes.find(({ id }) => id === input.outcomeId)
      if (matched) return matched
    }
    return input.believed ? node.believed : node.doubted
  }
  if (node.kind === 'choice' && node.say && input.kind === 'verdict') {
    if (input.outcomeId && node.say.outcomes) {
      const matched = node.say.outcomes.find(({ id }) => id === input.outcomeId)
      if (matched) return matched
    }
    return input.believed ? node.say.believed : node.say.doubted
  }
  if (node.kind === 'choice' && input.kind === 'choice') {
    const option = node.options[input.option]
    if (option && meetsCondition(state, option.needs)) return option
  }
  throw new RangeError(`${input.kind} is not possible at ${node.id}`)
}

export function advanceStory(story: StoryGraph, state: StoryState, input: StoryInput): StoryState {
  const outcome = outcomeOf(findNode(story, state.nodeId), state, input)
  const effect = 'effect' in outcome ? outcome.effect : undefined
  return enter(story, applyEffect(state, effect), outcome.next)
}

const possibleAsides = (node: StoryNode, state: StoryState): StoryInput[] =>
  (Object.keys(ASIDES) as AsideKind[]).flatMap((kind) =>
    asidesOf(node, kind).flatMap(({ needs }, index) =>
      meetsCondition(state, needs) ? [{ kind, index }] : [],
    ),
  )

export function possibleInputs(node: StoryNode, state: StoryState): StoryInput[] {
  switch (node.kind) {
    case 'scene':
    case 'chat':
      return [{ kind: 'next' }]
    case 'speak':
      return [
        ...(node.outcomes
          ? node.outcomes.map(({ id }, idx) => ({
              kind: 'verdict' as const,
              believed: idx === 0,
              outcomeId: id,
            }))
          : [
              { kind: 'verdict' as const, believed: true },
              { kind: 'verdict' as const, believed: false },
            ]),
        ...possibleAsides(node, state),
      ]
    case 'choice':
      return [
        ...node.options.flatMap((option, index) =>
          meetsCondition(state, option.needs) ? [{ kind: 'choice' as const, option: index }] : [],
        ),
        ...(node.say
          ? node.say.outcomes
            ? node.say.outcomes.map(({ id }, idx) => ({
                kind: 'verdict' as const,
                believed: idx === 0,
                outcomeId: id,
              }))
            : [true, false].map((believed) => ({ kind: 'verdict' as const, believed }))
          : []),
        ...possibleAsides(node, state),
      ]
    case 'gate':
    case 'ending':
      return []
  }
}

function outcomesIn(node: StoryNode) {
  const asides = (Object.keys(ASIDES) as AsideKind[]).flatMap((kind) => asidesOf(node, kind))
  switch (node.kind) {
    case 'scene':
    case 'chat':
      return [node]
    case 'speak':
      return [node.believed, node.doubted, ...(node.outcomes ?? []), ...asides]
    case 'choice':
      return [
        ...node.options,
        ...(node.say ? [node.say.believed, node.say.doubted, ...(node.say.outcomes ?? [])] : []),
        ...asides,
      ]
    case 'gate':
      return [...node.routes, { next: node.otherwise }]
    case 'ending':
      return []
  }
}

function brokenReferences(story: StoryGraph): string[] {
  const ids = (items: readonly { id: string }[]) => new Set(items.map(({ id }) => id))
  const nodes = ids(story.nodes)
  const cast = ids(story.cast)
  const holders = new Set([...cast, ...ids(story.meters ?? [])])
  const clues = ids(story.clues)
  const places = ids(story.places)
  const flags = new Set<string>()
  const errors: string[] = []
  const expectKnown = (from: string, what: string, known: Set<string>, id: string | undefined) => {
    if (id !== undefined && !known.has(id)) errors.push(`${from}: unknown ${what} ${id}`)
  }
  for (const node of story.nodes) {
    for (const outcome of outcomesIn(node)) {
      if (!('effect' in outcome)) continue
      const { flag, flags: more = [] } = outcome.effect ?? {}
      for (const set of [flag, ...more]) if (set) flags.add(set)
    }
  }
  if (nodes.size !== story.nodes.length) errors.push('two nodes share an id')
  expectKnown('start', 'node', nodes, story.start)
  for (const node of story.nodes) {
    for (const outcome of outcomesIn(node)) {
      expectKnown(node.id, 'node', nodes, outcome.next)
      const effect = 'effect' in outcome ? outcome.effect : undefined
      for (const who of Object.keys(effect?.bond ?? {})) expectKnown(node.id, 'cast', holders, who)
      expectKnown(node.id, 'clue', clues, effect?.clue)
      if ('reply' in outcome && outcome.reply?.who !== 'you') {
        expectKnown(node.id, 'cast', cast, outcome.reply?.who)
      }
      const when: Condition | undefined =
        'when' in outcome
          ? outcome.when
          : 'needs' in outcome
            ? (outcome.needs as Condition | undefined)
            : undefined
      for (const { who } of bondRanges(when)) expectKnown(node.id, 'cast', holders, who)
      expectKnown(node.id, 'clue', clues, when?.clue)
      expectKnown(node.id, 'flag', flags, when?.flag)
      expectKnown(node.id, 'flag', flags, when?.notFlag)
      for (const flag of when?.allFlags ?? []) expectKnown(node.id, 'flag', flags, flag)
      for (const clue of when?.allClues ?? []) expectKnown(node.id, 'clue', clues, clue)
    }
    if ('place' in node) expectKnown(node.id, 'place', places, node.place)
    if (node.kind === 'chat') expectKnown(node.id, 'cast', cast, node.with)
    if (node.kind === 'speak') expectKnown(node.id, 'cast', cast, node.to)
    if (node.kind === 'choice') expectKnown(node.id, 'cast', cast, node.say?.to)
    if (node.kind === 'scene' || node.kind === 'chat') {
      for (const { who } of node.lines) {
        if (who !== 'you') expectKnown(node.id, 'cast', cast, who)
      }
    }
  }
  return errors
}

const keyOf = ({ nodeId, bonds, clues, flags }: StoryState) =>
  JSON.stringify([nodeId, Object.entries(bonds).sort(), clues, flags])

export class TooManyStatesError extends RangeError {}

/** Walks every state a player can get into, recording which states lead to which. */
function exploreStory(story: StoryGraph, maxStates: number) {
  const start = startStory(story)
  const seen = new Map([[keyOf(start), start]])
  const cameFrom = new Map<string, string[]>()
  const queue = [start]
  for (let state = queue.pop(); state; state = queue.pop()) {
    if (seen.size > maxStates) throw new TooManyStatesError()
    const from = keyOf(state)
    for (const input of possibleInputs(findNode(story, state.nodeId), state)) {
      const next = advanceStory(story, state, input)
      const to = keyOf(next)
      const parents = cameFrom.get(to)
      if (parents) parents.push(from)
      else cameFrom.set(to, [from])
      if (!seen.has(to)) {
        seen.set(to, next)
        queue.push(next)
      }
    }
  }
  return { seen, cameFrom }
}

/** Proves a story by playing every route: nothing is unreachable and nobody gets stuck. */
export function checkStory(
  story: StoryGraph,
  maxStates = MAX_STATES_CHECKED,
): { errors: string[]; endings: string[] } {
  const broken = brokenReferences(story)
  if (broken.length > 0) return { errors: broken, endings: [] }

  const { seen, cameFrom } = exploreStory(story, maxStates)
  const visited = new Set([...seen.values()].map(({ nodeId }) => nodeId))
  const isEnding = (id: string) => findNode(story, id).kind === 'ending'

  const canFinish = new Set([...seen].filter(([, s]) => isEnding(s.nodeId)).map(([key]) => key))
  const queue = [...canFinish]
  for (let key = queue.pop(); key; key = queue.pop()) {
    for (const previous of cameFrom.get(key) ?? []) {
      if (!canFinish.has(previous)) {
        canFinish.add(previous)
        queue.push(previous)
      }
    }
  }

  const unreached = story.nodes.filter((node) => node.kind !== 'gate' && !visited.has(node.id))
  const stuck = new Set(
    [...seen].filter(([key]) => !canFinish.has(key)).map(([, state]) => state.nodeId),
  )
  return {
    errors: [
      ...unreached.map(({ id }) => `never reached: ${id}`),
      ...[...stuck].sort().map((id) => `no way to finish from: ${id}`),
    ],
    endings: [...visited].filter(isEnding).sort(),
  }
}
