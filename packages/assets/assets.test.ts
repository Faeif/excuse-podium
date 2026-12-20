import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadScenarios } from '@ep/scenarios'
import { expect, test } from 'vitest'
import manifest from './manifest.json' with { type: 'json' }
import { assetPath, hasAsset } from './src/index.ts'

const ROOT = fileURLToPath(new URL('.', import.meta.url))

test('every manifest rendition exists on disk', () => {
  for (const entry of Object.values(manifest))
    for (const rel of Object.values(entry.src))
      expect(existsSync(`${ROOT}public/${rel}`), rel).toBe(true)
})

test('assetPath picks the smallest rendition that is wide enough', () => {
  expect(assetPath('sticker.mic', 200)).toMatch(/@256\.webp$/)
  expect(assetPath('sticker.mic', 64)).toMatch(/@128\.webp$/)
  expect(assetPath('sticker.mic', 9999)).toMatch(/@256\.webp$/)
})

test('every stage backdrop and cast neutral pose exists', () => {
  for (const s of loadScenarios().stages) {
    expect(hasAsset(s.spec.backdrop), s.spec.backdrop).toBe(true)
    for (const c of s.spec.cast) expect(hasAsset(`${c.asset}.neutral`), c.asset).toBe(true)
  }
})
