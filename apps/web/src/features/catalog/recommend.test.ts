import type { CatalogSummaryItem } from '@ep/contracts'
import { expect, test } from 'vitest'
import type { SoloSave } from '../solo/soloSave.ts'
import { stockShelf } from './recommend.ts'

const items = Array.from({ length: 100 }, (_, i) => ({
  id: `story-${i}`,
  episodeNumber: i + 1,
  seasonId: `s${i % 10}`,
  flagship: i % 10 === 0,
  difficulty: (i % 5) + 1,
})) as unknown as CatalogSummaryItem[]
const nothing = (): SoloSave => ({ endings: [] })

test('the shelf stays put for a day and changes with the next one', () => {
  const ids = (seed: number) => stockShelf(items, nothing, seed).fresh.map(({ id }) => id)
  expect(ids(1)).toEqual(ids(1))
  expect(ids(1)).not.toEqual(ids(2))
  expect(new Set(ids(1)).size).toBe(100)
})

test('the first ten stories come from ten different seasons', () => {
  for (let seed = 0; seed < 20; seed++) {
    const seasons = stockShelf(items, nothing, seed)
      .fresh.slice(0, 10)
      .map(({ seasonId }) => seasonId)
    expect(new Set(seasons).size).toBe(10)
  }
})

test('finished stories leave the shelf and half-played ones are offered again', () => {
  const save = (id: string) => {
    if (id === 'story-1') return { endings: ['ending-busted'] }
    if (id === 'story-2') return { endings: [], turn: {} } as unknown as SoloSave
    return nothing()
  }
  const { unfinished, fresh } = stockShelf(items, save, 1)
  expect(unfinished.map(({ id }) => id)).toEqual(['story-2'])
  expect(fresh.map(({ id }) => id)).not.toContain('story-1')
  expect(fresh).toHaveLength(98)
})

test('a newcomer is usually offered an easy or flagship story first', () => {
  const firsts = Array.from({ length: 200 }, (_, seed) => stockShelf(items, nothing, seed).fresh[0])
  const friendly = firsts.filter((item) => item && (item.flagship || item.difficulty <= 2)).length
  expect(friendly).toBeGreaterThan(120)
})

test('seenIds rotates top picks forward on refresh instead of pinning identical cards', () => {
  const firstRun = stockShelf(items, nothing, 11)
    .fresh.slice(0, 6)
    .map(({ id }) => id)
  const secondRun = stockShelf(items, nothing, 12, new Set(firstRun))
    .fresh.slice(0, 6)
    .map(({ id }) => id)
  expect(secondRun[0]).not.toBe(firstRun[0])
  expect(secondRun.filter((id) => firstRun.includes(id)).length).toBe(0)
})
