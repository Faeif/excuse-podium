import { expect, test } from 'vitest'
import { storyEngine } from '../src/domain/storyEngine.ts'

const board = [
  { id: 'intro', kind: 'narrator', nextBlockIds: ['pick'] },
  { id: 'pick', kind: 'branch', nextBlockIds: ['left', 'right'] },
  { id: 'left', kind: 'ending', nextBlockIds: [] },
  { id: 'right', kind: 'ending', nextBlockIds: [] },
]
test('traverse all paths and stop at the selected ending', () => {
  const story = storyEngine(board)
  expect(story.map.map((layer) => layer.map((node) => node.id))).toEqual([
    ['intro'],
    ['pick'],
    ['left', 'right'],
  ])
  expect(story.next('intro')).toBe('pick')
  for (const choice of ['left', 'right']) {
    expect(story.next('pick', { a: choice, b: choice })).toBe(choice)
    expect(story.next(choice)).toBeNull()
  }
  expect(story.next('pick', { a: 'right', b: 'left' })).toBe('left')
  expect(() => story.next('pick', { a: 'intro' })).toThrow()
  expect(() => story.next('missing')).toThrow()
})
test('reject dead ends and cycles before playing', () => {
  expect(() => storyEngine(board.slice(0, 2))).toThrow()
  expect(() => storyEngine([{ ...board[0], nextBlockIds: ['intro'] }, ...board.slice(1)])).toThrow()
})

test('tie follows the highest meter among voters, never an unvoted seat', () => {
  const story = storyEngine(board)
  const tied = { a: 'left', b: 'right' }
  const tieBreak = { kind: 'vote' as const, meters: { b: 9, a: 2, spectator: 100 } }
  expect(story.next('pick', tied, tieBreak)).toBe('right')
  expect(story.next('pick', { ...tied, c: 'left' }, tieBreak)).toBe('left')
  expect(story.next('pick', tied, { kind: 'vote', meters: { b: 9, a: 9 } })).toBe('left')
})

const carry = { meters: { heat: 7 }, items: ['ticket'], memoryQuotes: [], secretsUnlocked: [] }
const condition = { meterId: 'heat', min: 7, requiredItem: 'ticket' }
test('automatic branch checks both item and meter, and rejects oversized state', () => {
  const story = storyEngine(board)
  const auto = { kind: 'condition' as const, condition, carry }
  expect(story.next('pick', {}, auto)).toBe('left')
  expect(story.next('pick', { a: 'left' }, { ...auto, carry: { ...carry, items: [] } })).toBe(
    'right',
  )
  expect(() =>
    story.next('pick', {}, { ...auto, carry: { ...carry, items: ['one', 'two', 'three'] } }),
  ).toThrow()
})
test('ending rules require a fallback and prioritize matching rules over the fallback', () => {
  const story = storyEngine([
    { id: 'scene', kind: 'scene', nextBlockIds: ['left', 'right'] },
    ...board.slice(2),
  ])
  const rules = [
    { endingId: 'left', priority: 0, condition: null },
    { endingId: 'right', priority: 1, condition },
  ]
  const outcome = { kind: 'ending' as const, rules, carry }
  expect(story.next('scene', {}, outcome)).toBe('right')
  expect(story.next('scene', {}, { ...outcome, carry: { ...carry, meters: { heat: 6 } } })).toBe(
    'left',
  )
  expect(() => story.next('scene', {}, { ...outcome, rules: rules.slice(1) })).toThrow()
  expect(() =>
    story.next(
      'scene',
      {},
      { ...outcome, rules: [...rules, { endingId: 'unknown', priority: 2, condition }] },
    ),
  ).toThrow()
})
