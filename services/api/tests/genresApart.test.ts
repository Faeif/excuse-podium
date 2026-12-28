import { describe, expect, test } from 'vitest'
import { genresApart } from '../src/domain/genresApart.ts'

const of = (genres: string) =>
  [...genres].map((genre, at) => ({ at, genre: genre === '-' ? null : genre }))
const show = (list: { genre: string | null }[]) => list.map(({ genre }) => genre ?? '-').join('')

describe('genresApart', () => {
  test('two of one genre do not touch while there is another to put between them', () => {
    expect(show(genresApart(of('aaabbc')))).toBe('ababac')
  })
  test('keeps the order of a list that is fine, and of one with no other genre', () => {
    expect(genresApart(of('abca'))).toEqual(of('abca'))
    expect(genresApart(of('aaa'))).toEqual(of('aaa'))
  })
  test('stories without a genre stay where they are, and none is lost', () => {
    expect(genresApart(of('--a-'))).toEqual(of('--a-'))
    expect(
      genresApart(of('aabbbbca'))
        .map(({ at }) => at)
        .toSorted(),
    ).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
  })
})
