import { computeStoryBoardLayers, StoryBoard } from '@ep/contracts'

export function storyEngine(input: unknown) {
  const blocks = StoryBoard.parse(input)
  const byId = new Map(blocks.map((node) => [node.id, node]))
  return {
    map: computeStoryBoardLayers(blocks),
    next(id: string, votes: Readonly<Record<string, string>> = {}, endingId?: string) {
      const node = byId.get(id)
      if (!node) throw new RangeError('Unknown block')
      if (node.kind === 'ending') return null
      const [first, second] = node.nextBlockIds
      if (!first) throw new RangeError('Dead end')
      if (!second) return first
      if (node.kind !== 'branch') {
        if (endingId !== first && endingId !== second)
          throw new RangeError('Expected an eligible ending')
        return endingId
      }
      let margin = 0
      for (const vote of Object.values(votes)) {
        if (vote !== first && vote !== second) throw new RangeError('Unknown choice')
        margin += vote === first ? 1 : -1
      }
      // Author order breaks ties, including an empty ballot.
      return margin >= 0 ? first : second
    },
  }
}
