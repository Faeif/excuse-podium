import type { CatalogListResponse, CatalogSummaryItem } from '@ep/contracts'
import { describe, expect, test } from 'vitest'
import type { SoloSave } from '../solo/soloSave.ts'
import { shelvesOf } from './shelves.ts'

const SEASONS = ['s1', 's2', 's3', 's4']
const items = SEASONS.flatMap((seasonId, season) =>
  Array.from({ length: 10 }, (_, index) => ({
    id: `${seasonId}-${index}`,
    episodeNumber: season * 10 + index + 1,
    seasonId,
    flagship: false,
    difficulty: (index % 5) + 1,
  })),
) as unknown as CatalogSummaryItem[]
const catalog = {
  total: items.length,
  seasons: SEASONS.map((id) => ({ id })),
  items,
} as unknown as CatalogListResponse
const nothing = (): SoloSave => ({ endings: [] })
const ids = (list: readonly CatalogSummaryItem[]) => list.map(({ id }) => id)

describe('shelvesOf', () => {
  test('a first visit starts with a mix of genres and nothing about the past', () => {
    const { pick, unfinished, forYou, because } = shelvesOf(catalog, nothing, 7)
    expect(unfinished).toEqual([])
    expect(because).toBeNull()
    expect(ids(forYou)).not.toContain(pick?.id)
    const neighbours = forYou.slice(1).map((item, at) => item.seasonId === forYou[at]?.seasonId)
    expect(neighbours).not.toContain(true)
  })

  test('what somebody finished brings more like it, without the story itself', () => {
    const { because, genres } = shelvesOf(
      catalog,
      (id) => (id === 's3-4' ? { endings: ['good'] } : nothing()),
      7,
    )
    expect(because?.like.id).toBe('s3-4')
    expect(ids(because?.items ?? []).every((id) => id.startsWith('s3-'))).toBe(true)
    expect(ids(because?.items ?? [])).not.toContain('s3-4')
    expect(genres[0]?.season.id).toBe('s3')
  })

  test('every story has its place in the full list exactly once', () => {
    const { all } = shelvesOf(catalog, (id) => (id === 's1-0' ? { endings: ['a'] } : nothing()), 7)
    expect(new Set(ids(all)).size).toBe(items.length)
    expect(all.at(-1)?.id).toBe('s1-0')
  })

  test('easy stories are easy and not already shown above', () => {
    const { easy, forYou, pick } = shelvesOf(catalog, nothing, 7)
    expect(easy.every(({ difficulty }) => difficulty <= 2)).toBe(true)
    expect(ids(easy).filter((id) => ids(forYou).includes(id) || id === pick?.id)).toEqual([])
  })

  test('todays pick skips locked sequels and stories that cannot be answered by typing first', () => {
    const first = shelvesOf(catalog, nothing, 7).pick
    const marked = items.map((item) =>
      item.id === first?.id
        ? { ...item, part: { number: 2, after: 's1-0', titleTh: 'ก่อน', titleEn: 'Before' } }
        : { ...item, speaksFirst: item.id === 's4-9' },
    )
    const { pick, forYou, all } = shelvesOf({ ...catalog, items: marked }, nothing, 7)
    expect(pick?.id).toBe('s4-9')
    expect(ids(forYou)).not.toContain('s4-9')
    expect(new Set(ids(all)).size).toBe(items.length)
  })
})
