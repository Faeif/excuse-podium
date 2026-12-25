import { type OwnPicture, ownAsset } from '@ep/contracts'
import { expect, test } from 'vitest'
import { layOutPictures } from './pictureBoard.ts'

const idOf = (n: number) => `00000000-0000-4000-8000-00000000000${n}`
const asset = (n: number) => ownAsset(idOf(n), 'character')
const own = (n: number, refs: string[] = []): OwnPicture => ({
  id: idOf(n),
  kind: 'character',
  name: String(n),
  artist: '',
  poses: ['neutral'],
  isDrawn: true,
  isStyle: false,
  recipe: { wish: 'x', model: 'm', refs },
})

test('a picture stands to the right of everything it was drawn from', () => {
  const board = layOutPictures([own(3, [asset(2), 'character.bride']), own(2, [asset(1)]), own(1)])
  const column = Object.fromEntries(board.placed.map((it) => [it.asset, it.column]))
  expect(column).toEqual({ [asset(1)]: 0, 'character.bride': 0, [asset(2)]: 1, [asset(3)]: 2 })
  expect(board.wires).toHaveLength(3)
})

test('no two pictures share a place, and those on their own come underneath', () => {
  const board = layOutPictures([own(5), own(4, [asset(1)]), own(3, [asset(1)]), own(1)])
  const spots = board.placed.map(({ column, row }) => `${column}/${row}`)
  expect(new Set(spots).size).toBe(4)
  const alone = board.placed.find((it) => it.asset === asset(5))
  expect(alone?.row).toBe(2)
})

test('a source that was deleted leaves no wire behind', () => {
  const board = layOutPictures([own(2, [asset(9)])])
  expect(board).toMatchObject({ wires: [], columns: 1, rows: 1 })
})
