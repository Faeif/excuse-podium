import {
  advanceStory,
  findNode,
  possibleInputs,
  type StoryGraph,
  startStory,
} from './branchingStory.ts'
import { wordsOf } from './spokenLine.ts'

/** Speech runs at about this pace, with a breath after every line and time to think of an excuse. */
const LETTERS_PER_SECOND = 13
const BREATH_SECONDS = 0.5
const ANSWER_SECONDS = 12

const secondsToSay = (text: string) =>
  wordsOf(text).replace(/\s/g, '').length / LETTERS_PER_SECOND + BREATH_SECONDS

/** About how long one way through takes, in whole minutes. */
export function playMinutes(graph: StoryGraph): number {
  let state = startStory(graph)
  let node = findNode(graph, state.nodeId)
  let seconds = 0
  // Every answer leads on, so a story that takes more steps than it has places goes in circles.
  for (let step = 0; node.kind !== 'ending' && step < graph.nodes.length * 2; step++) {
    if ('lines' in node) for (const { say } of node.lines) seconds += secondsToSay(say)
    const [input] = possibleInputs(node, state)
    if (!input) break
    if (input.kind !== 'next') seconds += ANSWER_SECONDS
    state = advanceStory(graph, state, input)
    node = findNode(graph, state.nodeId)
  }
  return Math.max(1, Math.round(seconds / 60))
}
