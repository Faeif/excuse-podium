import {
  advanceStory,
  BOND_LIMIT,
  findNode,
  matchesLiveWord,
  type SoloBeat,
  type SoloRules,
  type SoloState,
  type SoloTalk,
  type SoloTurnRequest,
  type SoloTurnResponse,
  type StoryState,
  saysWholeWord,
  startStory,
} from '@ep/contracts'
import type { SoloStory } from '@ep/scenarios'
import type { HeardExcuse, SoloReaction } from './soloJudge.ts'

type Verdict = NonNullable<SoloTurnResponse['verdict']>
type Move = SoloTurnRequest['move']
type Ask = (heard: HeardExcuse) => Promise<SoloReaction | null>

const METER_MIDDLE = 50
const toMeter = (bond: number) => METER_MIDDLE + (bond * METER_MIDDLE) / BOND_LIMIT

/** The saved position does not fit the story, for example after an episode was rewritten. */
export class InvalidSoloMoveError extends Error {}

export function judgeExcuse(
  text: string,
  words: SoloStory['words'],
  usedWords: readonly string[],
  rules: SoloRules,
): Verdict {
  const banned = words.banned.find((word) => saysWholeWord(text, word))
  if (banned) return { believed: false, reason: 'banned-word', word: banned }
  if (text.length < rules.minExcuseChars) return { believed: false, reason: 'too-short' }
  const word = words.must.find((item) => !usedWords.includes(item) && matchesLiveWord(text, item))
  return word ? { believed: true, word } : { believed: false, reason: 'no-word' }
}

function decisionAt(story: SoloStory, state: SoloState) {
  const node = story.nodes.find(({ id }) => id === state.nodeId)
  const castMatches =
    Object.keys(state.bonds).length === story.cast.length &&
    story.cast.every(({ id }) => state.bonds[id] !== undefined)
  if (node?.kind !== 'choice' || !castMatches) throw new InvalidSoloMoveError()
  return node
}

type Decision = ReturnType<typeof decisionAt>
type Heard = {
  usedWords: string[]
  reply?: string
  leansTo?: number | null
} & ({ verdict: Verdict; talk?: undefined } | { verdict?: undefined; talk: SoloTalk })

const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value))

/** One round of the argument: the rules and the character's reply together move the listener. */
async function hearExcuse(
  story: SoloStory,
  move: Extract<Move, { kind: 'say' }>,
  rules: SoloRules,
  ask: Ask,
): Promise<Heard> {
  const { rounds, winAt, maxSway, wordBonus } = rules.talk
  const { usedWords, talk = { said: [], sway: 0 } } = move.state
  const ruling = judgeExcuse(move.text, story.words, usedWords, rules)
  const mustDoubt = ruling.reason === 'banned-word'
  const reaction = await ask({
    nodeId: move.state.nodeId,
    excuse: move.text,
    before: talk.said,
    lastChance: talk.said.length + 1 >= rounds,
    mustDoubt,
  })
  const word = ruling.believed ? ruling.word : undefined
  const heard = {
    usedWords: word ? [...usedWords, word] : usedWords,
    ...(reaction && { reply: reaction.line, leansTo: reaction.leansTo }),
  }
  if (mustDoubt) return { ...heard, verdict: ruling }
  if (!reaction) return { ...heard, verdict: talk.sway > 0 ? { believed: true } : ruling }

  const moved = clamp(Math.round(reaction.sway), maxSway) + (word ? wordBonus : 0)
  const sway = clamp(talk.sway + moved, winAt)
  const said = [...talk.said, { you: move.text, them: reaction.line }]
  if (Math.abs(sway) < winAt && said.length < rounds) return { ...heard, talk: { said, sway } }
  return {
    ...heard,
    verdict:
      sway > 0
        ? { believed: true, ...(word && { word }) }
        : { believed: false, reason: 'not-convincing' },
  }
}

function placeOf(story: SoloStory, placeId: string): SoloBeat['place'] {
  const place = story.places.find(({ id }) => id === placeId)
  if (!place) throw new RangeError(`unknown place ${placeId}`)
  return { name: place.name, backdrop: place.backdrop }
}

/** Plays every scene up to the next thing the player has to decide. */
function playScenes(story: SoloStory, from: StoryState) {
  const beats: SoloBeat[] = []
  let state = from
  let node = findNode(story, state.nodeId)
  while (node.kind === 'scene') {
    const place = placeOf(story, node.place)
    beats.push(...node.lines.map((line) => ({ ...line, place })))
    state = advanceStory(story, state, { kind: 'next' })
    node = findNode(story, state.nodeId)
  }
  return { beats, state, node }
}

function describeNext(
  story: SoloStory,
  node: ReturnType<typeof playScenes>['node'],
  { usedWords, talk }: Pick<SoloState, 'usedWords' | 'talk'>,
  rules: SoloRules,
): SoloTurnResponse['next'] {
  if (node.kind === 'ending') {
    return { kind: 'ending', id: node.id, tone: node.tone, title: node.title, text: node.text }
  }
  if (node.kind !== 'choice') throw new RangeError(`${node.id}: solo play cannot stop here`)
  const listener = story.cast.find(({ id }) => id === node.say?.to)
  return {
    kind: 'answer',
    prompt: node.prompt,
    options: node.options.map(({ label, tone }, index) => ({
      index,
      label,
      ...(tone && { tone }),
    })),
    ...(listener && {
      say: {
        to: listener.name,
        must: story.words.must.map((word) => ({ word, used: usedWords.includes(word) })),
        banned: [...story.words.banned],
        maxChars: rules.maxExcuseChars,
        talk: {
          sway: talk?.sway ?? 0,
          goal: rules.talk.winAt,
          left: rules.talk.rounds - (talk?.said.length ?? 0),
        },
      },
    }),
  }
}

type Shown = {
  before: StoryState
  state: StoryState
  node: Decision | ReturnType<typeof playScenes>['node']
  beats: SoloBeat[]
  usedWords: string[]
  talk?: SoloTalk | undefined
  verdict?: Verdict | undefined
}

function describeTurn(story: SoloStory, rules: SoloRules, shown: Shown): SoloTurnResponse {
  const { before, state, node, beats, usedWords, talk, verdict } = shown
  const { nodeId, bonds, clues, flags } = state
  return {
    title: story.title,
    state: {
      nodeId,
      bonds: { ...bonds },
      clues: [...clues],
      flags: [...flags],
      usedWords,
      ...(talk && { talk }),
    },
    act: { now: node.kind === 'choice' ? (node.act ?? 1) : story.acts, total: story.acts },
    cast: story.cast.map(({ id, name, portrait }) => ({ id, name, portrait: portrait as string })),
    meters: story.cast.flatMap(({ id, meter }) => {
      if (!meter) return []
      const value = toMeter(bonds[id] ?? 0)
      const change = value - toMeter(before.bonds[id] ?? 0)
      return [{ label: meter.label, value, goal: toMeter(meter.goal), change }]
    }),
    ...(verdict && { verdict }),
    beats,
    next: describeNext(story, node, { usedWords, talk }, rules),
  }
}

/** The listener has not decided yet, so nothing in the story moves except the argument. */
function keepTalking(story: SoloStory, node: Decision, talk: SoloTalk, before: number) {
  const place = story.nodes.find((item) => item.kind === 'scene' && item.act === node.act)
  const last = talk.said.at(-1)
  if (place?.kind !== 'scene' || !last) throw new RangeError(`${node.id}: no scene to talk in`)
  const moved = Math.sign(talk.sway - before)
  const pose = (['shocked-rage', 'neutral', 'roast-laugh'] as const)[moved + 1]
  const here = placeOf(story, place.place)
  return [
    { who: 'you', say: last.you, place: here },
    { who: node.say?.to, say: last.them, pose, place: here },
  ]
}

function goOn(story: SoloStory, from: StoryState, said: string, reply?: string) {
  const { beats, ...rest } = playScenes(story, from)
  const [answer, ...later] = beats
  if (!answer) return { ...rest, beats }
  const you = { who: 'you', say: said, place: answer.place }
  return { ...rest, beats: [you, { ...answer, say: reply ?? answer.say }, ...later] }
}

export async function playSoloTurn(
  story: SoloStory,
  move: Move,
  rules: SoloRules,
  ask: Ask,
): Promise<SoloTurnResponse> {
  if (move.kind === 'start') {
    const before = startStory(story)
    return describeTurn(story, rules, { before, usedWords: [], ...playScenes(story, before) })
  }
  const before = move.state
  const node = decisionAt(story, before)
  if (move.kind === 'choice') {
    const option = node.options[move.option]
    if (!option) throw new InvalidSoloMoveError()
    const after = advanceStory(story, before, { kind: 'choice', option: move.option })
    const shown = goOn(story, after, option.label)
    return describeTurn(story, rules, { before, usedWords: before.usedWords, ...shown })
  }

  if (!node.say || move.text.length > rules.maxExcuseChars) throw new InvalidSoloMoveError()
  const { usedWords, verdict, talk, reply, leansTo } = await hearExcuse(story, move, rules, ask)
  if (talk) {
    const beats = keepTalking(story, node, talk, before.talk?.sway ?? 0)
    return describeTurn(story, rules, { before, state: before, node, beats, usedWords, talk })
  }
  const flag = verdict.believed ? node.options[leansTo ?? -1]?.effect?.flag : undefined
  const from = flag ? { ...before, flags: [...new Set([...before.flags, flag])].sort() } : before
  const after = advanceStory(story, from, { kind: 'verdict', believed: verdict.believed })
  const shown = goOn(story, after, move.text, reply)
  return describeTurn(story, rules, { before, usedWords, verdict, ...shown })
}
