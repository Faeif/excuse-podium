import {
  advanceStory,
  findNode,
  possibleInputs,
  type StoryGraph,
  startStory,
} from './branchingStory.ts'
import { phoneInWords } from './phone.ts'
import { wordsOf } from './spokenLine.ts'

/** Speech runs at about this pace, with a breath after every line and time to think of an excuse. */
const LETTERS_PER_SECOND = 13
const BREATH_SECONDS = 0.5
const ANSWER_SECONDS = 12

const secondsToSay = (text: string) =>
  wordsOf(text).replace(/\s/g, '').length / LETTERS_PER_SECOND + BREATH_SECONDS

/** Whoever comes to a place for the first time also reads what lies there. */
function readingTimes({ places }: StoryGraph) {
  const read = new Set<string>()
  return (node: ReturnType<typeof findNode>) => {
    const place = 'place' in node ? places.find(({ id }) => id === node.place) : undefined
    let seconds = 0
    for (const { id, note, phone } of place?.things ?? []) {
      if (read.has(id)) continue
      read.add(id)
      if (note) seconds += secondsToSay(note)
      if (phone) seconds += secondsToSay(phoneInWords(phone))
    }
    return seconds
  }
}

/** About how long one way through takes, in whole minutes. */
export function playMinutes(graph: StoryGraph): number {
  let state = startStory(graph)
  let node = findNode(graph, state.nodeId)
  const readingAt = readingTimes(graph)
  let seconds = readingAt(node)
  const visits = new Map([[node.id, 1]])
  const visitsTo = (id: string) => visits.get(id) ?? 0
  // Every answer leads on, so a story that takes more steps than it has places goes in circles.
  for (let step = 0; node.kind !== 'ending' && step < graph.nodes.length * 2; step++) {
    if ('lines' in node) for (const { say } of node.lines) seconds += secondsToSay(say)
    const ways = possibleInputs(node, state).map((input) => ({
      input,
      after: advanceStory(graph, state, input),
    }))
    // Somebody who may walk around looks at every place once before seeing one again.
    const [way] = ways.sort((a, b) => visitsTo(a.after.nodeId) - visitsTo(b.after.nodeId))
    if (!way) break
    if (way.input.kind !== 'next') seconds += ANSWER_SECONDS
    state = way.after
    node = findNode(graph, state.nodeId)
    if (visitsTo(node.id) === 0) seconds += readingAt(node)
    visits.set(node.id, visitsTo(node.id) + 1)
  }
  return Math.max(1, Math.round(seconds / 60))
}
