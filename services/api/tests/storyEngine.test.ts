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
