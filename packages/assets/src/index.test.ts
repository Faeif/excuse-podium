import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadScenarios } from '@ep/scenarios'
import { expect, test } from 'vitest'
import manifest from '../manifest.json' with { type: 'json' }
import { assetPath, assetSrcSet, assetUrl, hasAsset } from './index.ts'

const ROOT = fileURLToPath(new URL('..', import.meta.url))

test('every manifest rendition exists on disk', () => {
  for (const entry of Object.values(manifest))
    for (const rel of Object.values(entry.src))
      expect(existsSync(`${ROOT}public/${rel}`), rel).toBe(true)
})

test('assetPath, assetUrl and assetSrcSet resolve valid renditions', () => {
  expect(assetPath('sticker.mic', 200)).toMatch(/@256\.webp$/)
  expect(assetPath('sticker.mic', 64)).toMatch(/@128\.webp$/)
  expect(assetPath('sticker.mic', 9999)).toMatch(/@256\.webp$/)
  expect(assetUrl('sticker.mic', 64)).toMatch(/^\/files\/sticker\/mic@128\.webp$/)
  expect(assetSrcSet('sticker.mic')).toContain('128w')
  expect(assetSrcSet('sticker.mic')).toContain('256w')
})

test('every stage backdrop and cast neutral pose exists', () => {
  for (const s of loadScenarios().stages) {
    expect(hasAsset(s.spec.backdrop), s.spec.backdrop).toBe(true)
    for (const c of s.spec.cast) expect(hasAsset(`${c.asset}.neutral`), c.asset).toBe(true)
  }
})
