import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import {
  listCatalogSagaIds,
  loadAllCatalogEpisodes,
  loadPenNames,
  loadScenarios,
  loadUnchainedWorlds,
} from './index.ts'

const penNames = loadPenNames()
const pictures = readFileSync(new URL('../../assets/manifest.json', import.meta.url), 'utf8')

test('every story and stage is by exactly one pen name', () => {
  const written = penNames.flatMap(({ stories }) => stories)
  const stages = loadScenarios().stages.map(({ spec }) => spec)
  const unchained = loadUnchainedWorlds()
  const all = [
    ...loadAllCatalogEpisodes().map(({ id }) => id),
    ...stages.map(({ id }) => id),
    ...unchained.map(({ id }) => id),
    ...listCatalogSagaIds(),
  ]
  expect(written.toSorted()).toEqual(all.toSorted())
})

test('no two pen names look or sound the same', () => {
  for (const what of ['id', 'nameTh', 'nameEn', 'face', 'home', 'greetingTh', 'aboutTh'] as const)
    expect(new Set(penNames.map((pen) => pen[what])).size).toBe(penNames.length)
  const used = penNames.flatMap(({ face, home }) => [face, home])
  expect(used.filter((id) => !pictures.includes(`"${id}"`))).toEqual([])
})

test('the English side has no Thai in it', () => {
  const english = penNames.flatMap(({ nameEn, greetingEn, aboutEn }) => [
    nameEn,
    greetingEn,
    aboutEn,
  ])
  expect(english.filter((text) => /[\u0e00-\u0e7f]/.test(text))).toEqual([])
})
