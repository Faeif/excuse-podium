import {
  advanceStory,
  BOND_LIMIT,
  findNode,
  matchesLiveWord,
  type SoloBeat,
  type SoloRules,
  type SoloState,
  type SoloTurnRequest,
  type SoloTurnResponse,
  type StoryInput,
  type StoryState,
  startStory,
} from '@ep/contracts'
import type { SoloStory } from '@ep/scenarios'
import type { HeardExcuse, SoloReaction } from './soloJudge.ts'

type Verdict = NonNullable<SoloTurnResponse['verdict']>
type Move = SoloTurnRequest['move']
type Played = { input: StoryInput; said: string; verdict?: Verdict; reply?: string }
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
  const banned = words.banned.find((word) => matchesLiveWord(text, word))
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

async function playMove(
  story: SoloStory,
  move: Exclude<Move, { kind: 'start' }>,
  rules: SoloRules,
  ask: Ask,
): Promise<Played> {
  const node = decisionAt(story, move.state)
  if (move.kind === 'choice') {
    const option = node.options[move.option]
    if (!option) throw new InvalidSoloMoveError()
    return { input: { kind: 'choice', option: move.option }, said: option.label }
  }
  if (!node.say || move.text.length > rules.maxExcuseChars) throw new InvalidSoloMoveError()
  const ruling = judgeExcuse(move.text, story.words, move.state.usedWords, rules)
  const heard = { act: node.act, listenerId: node.say.to, excuse: move.text }
  const reaction =
    ruling.reason === 'too-short' ? null : await ask({ ...heard, mustDoubt: !ruling.believed })
  const verdict: Verdict =
    ruling.believed && reaction?.believed === false
      ? { believed: false, reason: 'not-convincing' }
      : ruling
  return {
    input: { kind: 'verdict', believed: verdict.believed },
    said: move.text,
    verdict,
    ...(reaction && { reply: reaction.line }),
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
  usedWords: readonly string[],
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
      },
    }),
  }
}

export async function playSoloTurn(
  story: SoloStory,
  move: Move,
  rules: SoloRules,
  ask: Ask,
): Promise<SoloTurnResponse> {
  const before: StoryState = move.kind === 'start' ? startStory(story) : move.state
  const played = move.kind === 'start' ? undefined : await playMove(story, move, rules, ask)
  const { beats, state, node } = playScenes(
    story,
    played ? advanceStory(story, before, played.input) : before,
  )
  const [answer, ...later] = beats
  const alreadyUsed = move.kind === 'start' ? [] : move.state.usedWords
  const newWord = played?.verdict?.believed ? played.verdict.word : undefined
  const usedWords = newWord ? [...alreadyUsed, newWord] : alreadyUsed
  return {
    title: story.title,
    state: { ...state, clues: [...state.clues], flags: [...state.flags], usedWords },
    act: { now: node.kind === 'choice' ? (node.act ?? 1) : story.acts, total: story.acts },
    cast: story.cast.map(({ id, name, portrait }) => ({ id, name, portrait: portrait as string })),
    meters: story.cast.flatMap(({ id, meter }) =>
      meter
        ? [
            {
              label: meter.label,
              value: toMeter(state.bonds[id] ?? 0),
              goal: toMeter(meter.goal),
              change: toMeter(state.bonds[id] ?? 0) - toMeter(before.bonds[id] ?? 0),
            },
          ]
        : [],
    ),
    ...(played?.verdict && { verdict: played.verdict }),
    beats: [
      ...(played && answer ? [{ who: 'you', say: played.said, place: answer.place }] : []),
      ...(answer ? [{ ...answer, say: played?.reply ?? answer.say }] : []),
      ...later,
    ],
    next: describeNext(story, node, usedWords, rules),
  }
}
