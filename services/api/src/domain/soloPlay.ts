import {
  advanceStory,
  BOND_LIMIT,
  type CastPose,
  findNode,
  matchesLiveWord,
  meetsCondition,
  type SoloBeat,
  type SoloRules,
  type SoloState,
  type SoloTalk,
  type SoloTurnRequest,
  type SoloTurnResponse,
  type StoryNode,
  type StoryState,
  saysWholeWord,
  startStory,
  type VoiceTone,
} from '@ep/contracts'
import type { SoloStory } from '@ep/scenarios'
import { type HeardExcuse, questionAt, type SoloReaction } from './soloJudge.ts'

type Verdict = NonNullable<SoloTurnResponse['verdict']>
type Move = SoloTurnRequest['move']
type SoloLine = Omit<SoloBeat, 'place'>
export type Ask = (heard: HeardExcuse) => Promise<SoloReaction | null>

/** How far the listener has to lean your way when the argument runs out. */
const NEEDED_SWAY = { easy: 0, normal: 1, strict: 2 } as const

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
  if (words.must.length === 0) return { believed: true }
  const word = words.must.find((item) => !usedWords.includes(item) && matchesLiveWord(text, item))
  return word ? { believed: true, word } : { believed: false, reason: 'no-word' }
}

function decisionAt(story: SoloStory, state: SoloState) {
  const node = story.nodes.find(({ id }) => id === state.nodeId)
  const known = [...story.cast, ...(story.meters ?? [])]
  const matches =
    Object.keys(state.bonds).length === known.length &&
    known.every(({ id }) => state.bonds[id] !== undefined)
  const question = questionAt(node)
  if (!question || !matches) throw new InvalidSoloMoveError()
  return question
}

type Decision = ReturnType<typeof decisionAt>
type Heard = {
  usedWords: string[]
  reply?: string
  tone?: VoiceTone | null | undefined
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
  const { judge = 'ai', strictness = 'normal' } = story.rules ?? {}
  const heardBy = judge === 'ai' ? ask : () => null
  const reaction = await heardBy({
    nodeId: move.state.nodeId,
    excuse: move.text,
    before: talk.said,
    lastChance: talk.said.length + 1 >= rounds,
    mustDoubt,
  })
  const word = ruling.believed ? ruling.word : undefined
  const heard = {
    usedWords: word ? [...usedWords, word] : usedWords,
    ...(reaction && { reply: reaction.line, tone: reaction.tone, leansTo: reaction.leansTo }),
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
      sway >= NEEDED_SWAY[strictness]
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
  node: Shown['node'],
  { state, usedWords, talk }: Pick<Shown, 'state' | 'usedWords' | 'talk'>,
  rules: SoloRules,
): SoloTurnResponse['next'] {
  if (node.kind === 'ending') {
    const { id, tone, title, text } = node
    const total = story.nodes.filter(({ kind }) => kind === 'ending').length
    return { kind: 'ending', id, tone, title, text, total }
  }
  const question = questionAt(node)
  if (!question) throw new RangeError(`${node.id}: solo play cannot stop here`)
  const listener = story.cast.find(({ id }) => id === question.say?.to)
  return {
    kind: 'answer',
    prompt: question.prompt,
    options: question.options.flatMap(({ label, tone, needs }, index) =>
      meetsCondition(state, needs) ? [{ index, label, ...(tone && { tone }) }] : [],
    ),
    ...(listener && {
      say: {
        to: listener.name,
        must: story.words.must.map((word) => ({ word, used: usedWords.includes(word) })),
        banned: [...story.words.banned],
        maxChars: rules.maxExcuseChars,
        ...(story.rules?.judge !== 'words' && {
          talk: {
            sway: talk?.sway ?? 0,
            goal: rules.talk.winAt,
            // The creator may have lowered the rounds while trying out a draft.
            left: Math.max(1, rules.talk.rounds - (talk?.said.length ?? 0)),
          },
        }),
      },
    }),
  }
}

type Shown = {
  before: StoryState
  state: StoryState
  node: StoryNode
  beats: SoloBeat[]
  usedWords: string[]
  talk?: SoloTalk | undefined
  verdict?: Verdict | undefined
}

const metersOf = ({ cast, meters = [] }: SoloStory) => [
  ...cast.flatMap(({ id, meter }) => (meter ? [{ id, ...meter }] : [])),
  ...meters,
]

function describeTurn(story: SoloStory, rules: SoloRules, shown: Shown): SoloTurnResponse {
  const { before, state, node, beats, usedWords, talk, verdict } = shown
  const { nodeId, bonds, clues, flags } = state
  const played = new Set(beats.flatMap(({ stage }) => stage?.own?.map(({ id }) => id) ?? []))
  const effects = story.effects?.filter(({ id }) => played.has(id)) ?? []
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
    act: {
      now: node.kind === 'ending' ? story.acts : (questionAt(node)?.act ?? 1),
      total: story.acts,
    },
    cast: story.cast.map(({ id, name, portrait }) => ({ id, name, portrait: portrait as string })),
    meters: metersOf(story).map(({ id, label, goal }) => {
      const value = toMeter(bonds[id] ?? 0)
      const change = value - toMeter(before.bonds[id] ?? 0)
      return { label, value, goal: toMeter(goal), change }
    }),
    ...(verdict && { verdict }),
    beats,
    ...(effects.length > 0 && { effects }),
    next: describeNext(story, node, { state, usedWords, talk }, rules),
  }
}

const saidWith = (tone: Heard['tone']) => (tone ? { stage: { voice: { tone } } } : {})

/** The listener has not decided yet, so nothing in the story moves except the argument. */
function keepTalking(
  story: SoloStory,
  node: Decision,
  talk: SoloTalk,
  before: number,
  tone: Heard['tone'],
) {
  const scene = story.nodes.find((item) => item.kind === 'scene' && item.act === node.act)
  const place = node.place ?? (scene?.kind === 'scene' ? scene.place : undefined)
  const last = talk.said.at(-1)
  if (!place || !last) throw new RangeError(`${node.id}: no scene to talk in`)
  const moved = Math.sign(talk.sway - before)
  const pose = (['shocked-rage', 'neutral', 'roast-laugh'] as const)[moved + 1]
  const here = placeOf(story, place)
  return [
    { who: 'you', say: last.you, place: here },
    { who: node.say?.to, say: last.them, pose, ...saidWith(tone), place: here },
  ]
}

/** A question with its own place keeps the reply there; otherwise the next scene is the reply. */
function goOn(
  story: SoloStory,
  from: StoryState,
  question: Decision,
  said: string,
  reply?: SoloLine,
) {
  const { beats, ...rest } = playScenes(story, from)
  if (question.place) {
    const place = placeOf(story, question.place)
    const heard = [{ who: 'you', say: said }, ...(reply ? [reply] : [])]
    return { ...rest, beats: [...heard.map((line) => ({ ...line, place })), ...beats] }
  }
  const [answer, ...later] = beats
  if (!answer) return { ...rest, beats }
  const you = { who: 'you', say: said, place: answer.place }
  const { say = answer.say, stage = answer.stage } = reply ?? {}
  return { ...rest, beats: [you, { ...answer, say, ...(stage && { stage }) }, ...later] }
}

export async function playSoloTurn(
  story: SoloStory,
  move: Move,
  sharedRules: SoloRules,
  ask: Ask,
): Promise<SoloTurnResponse> {
  const { talk: talkRules } = sharedRules
  const { rounds = talkRules.rounds } = story.rules ?? {}
  const rules = { ...sharedRules, talk: { ...talkRules, rounds } }
  if (move.kind === 'start') {
    const before = startStory(story)
    return describeTurn(story, rules, { before, usedWords: [], ...playScenes(story, before) })
  }
  const before = move.state
  const node = decisionAt(story, before)
  if (move.kind === 'choice') {
    const option = node.options[move.option]
    if (!option || !meetsCondition(before, option.needs)) throw new InvalidSoloMoveError()
    const after = advanceStory(story, before, { kind: 'choice', option: move.option })
    const shown = goOn(story, after, node, option.label, option.reply)
    return describeTurn(story, rules, { before, usedWords: before.usedWords, ...shown })
  }

  if (!node.say || move.text.length > rules.maxExcuseChars) throw new InvalidSoloMoveError()
  const { usedWords, verdict, talk, reply, tone, leansTo } = await hearExcuse(
    story,
    move,
    rules,
    ask,
  )
  if (talk) {
    const beats = keepTalking(story, node, talk, before.talk?.sway ?? 0, tone)
    return describeTurn(story, rules, { before, state: before, node, beats, usedWords, talk })
  }
  const leaning = verdict.believed ? node.options[leansTo ?? -1] : undefined
  const flag = leaning && meetsCondition(before, leaning.needs) ? leaning.effect?.flag : undefined
  const from = flag ? { ...before, flags: [...new Set([...before.flags, flag])].sort() } : before
  const after = advanceStory(story, from, { kind: 'verdict', believed: verdict.believed })
  const { to, believed, doubted } = node.say
  const pose = verdict.believed ? 'roast-laugh' : 'shocked-rage'
  const answer = reply
    ? { who: to, say: reply, pose: pose as CastPose, ...saidWith(tone) }
    : (verdict.believed ? believed : doubted).reply
  const shown = goOn(story, after, node, move.text, answer)
  return describeTurn(story, rules, { before, usedWords, verdict, ...shown })
}
