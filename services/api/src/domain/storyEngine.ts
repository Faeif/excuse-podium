import {
  computeStoryBoardLayers,
  type EndingCondition,
  type EndingRule,
  StoryBoard,
  type StoryCarryOver,
  StoryDecision,
} from '@ep/contracts'

function matches(condition: EndingCondition, state: StoryCarryOver) {
  if (condition.requiredItem && !state.items.includes(condition.requiredItem)) return false
  if (!condition.meterId) return true
  const meter = state.meters[condition.meterId]
  return (
    typeof meter === 'number' &&
    (condition.min === undefined || meter >= condition.min) &&
    (condition.max === undefined || meter <= condition.max)
  )
}

function ending(targets: string[], rules: EndingRule[], carry: StoryCarryOver) {
  const fallback = rules.filter((rule) => rule.condition === null)
  if (fallback.length !== 1 || rules.some((rule) => !targets.includes(rule.endingId)))
    throw new RangeError('Invalid ending rules')
  const selected =
    rules
      .filter((rule) => rule.condition && matches(rule.condition, carry))
      .sort((a, b) => b.priority - a.priority)[0] ?? fallback[0]
  if (!selected) throw new RangeError('Missing ending')
  return selected.endingId
}

function vote(
  first: string,
  second: string,
  votes: Readonly<Record<string, string>>,
  meters: Record<string, number>,
) {
  let margin = 0
  let highFirst = -Infinity
  let highSecond = -Infinity
  for (const [id, choice] of Object.entries(votes)) {
    if (choice !== first && choice !== second) throw new RangeError('Unknown choice')
    const meter = Object.hasOwn(meters, id) ? (meters[id] ?? -Infinity) : -Infinity
    if (choice === first) {
      margin++
      highFirst = Math.max(highFirst, meter)
    } else {
      margin--
      highSecond = Math.max(highSecond, meter)
    }
  }
  // Author order resolves equal meters or an empty ballot.
  if (margin === 0) return highSecond > highFirst ? second : first
  return margin > 0 ? first : second
}

export function storyEngine(input: unknown) {
  const blocks = StoryBoard.parse(input)
  const byId = new Map(blocks.map((node) => [node.id, node]))
  return {
    map: computeStoryBoardLayers(blocks),
    next(id: string, votes: Readonly<Record<string, string>> = {}, decision?: StoryDecision) {
      const node = byId.get(id)
      if (!node) throw new RangeError('Unknown block')
      if (node.kind === 'ending') return null
      const [first, second] = node.nextBlockIds
      if (!first) throw new RangeError('Dead end')
      if (!second) return first
      const policy = decision === undefined ? undefined : StoryDecision.parse(decision)
      if (node.kind !== 'branch') {
        if (policy?.kind !== 'ending') throw new RangeError('Expected ending rules')
        return ending(node.nextBlockIds, policy.rules, policy.carry)
      }
      if (policy?.kind === 'condition')
        return matches(policy.condition, policy.carry) ? first : second
      if (policy?.kind === 'ending') throw new RangeError('Expected a branch decision')
      return vote(first, second, votes, policy?.meters ?? {})
    },
  }
}
