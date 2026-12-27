import { existsSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { CAST_POSES } from '@ep/contracts'
import { loadScenarios } from '@ep/scenarios'
import { expect, test } from 'vitest'
import manifest from '../manifest.json' with { type: 'json' }
import {
  assetPath,
  assetSrcSet,
  assetUrl,
  audioAssetUrl,
  audioManifest,
  hasAsset,
  hasAudioAsset,
  sceneSoundOf,
  sceneThemes,
} from './index.ts'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const MAX_AUDIO_BYTES = 2 * 1024 * 1024

test('every manifest rendition exists on disk', () => {
  for (const entry of Object.values(manifest))
    for (const rel of Object.values(entry.src))
      expect(existsSync(`${ROOT}public/${rel}`), rel).toBe(true)
})

test('every CC0 audio asset exists on disk, has license metadata, and is <= 2 MB', () => {
  for (const [id, entry] of Object.entries(audioManifest)) {
    const abs = `${ROOT}public/${entry.path}`
    expect(existsSync(abs), abs).toBe(true)
    expect(statSync(abs).size).toBeLessThanOrEqual(MAX_AUDIO_BYTES)
    expect(entry.license).toBe('CC0-1.0')
    expect(entry.lufsTarget).toBe(-16)
    expect(hasAudioAsset(id)).toBe(true)
  }
  for (const s of loadScenarios().stages) {
    const stingId = `audio.sting.${s.spec.id}`
    expect(hasAudioAsset(stingId), stingId).toBe(true)
    if (hasAudioAsset(stingId)) {
      expect(audioAssetUrl(stingId)).toMatch(/^\/audio\/sting-.*\.m4a$/)
    }
  }
})

test('assetPath, assetUrl and assetSrcSet resolve valid renditions', () => {
  expect(assetPath('sticker.mic', 200)).toMatch(/@256\.webp$/)
  expect(assetPath('sticker.mic', 64)).toMatch(/@128\.webp$/)
  expect(assetPath('sticker.mic', 9999)).toMatch(/@256\.webp$/)
  expect(assetUrl('sticker.mic', 64)).toMatch(/^\/files\/sticker\/mic@128\.webp$/)
  expect(assetSrcSet('sticker.mic')).toContain('128w')
  expect(assetSrcSet('sticker.mic')).toContain('256w')
})

test('every stage has a backdrop, and every cast member has art for every expression', () => {
  for (const s of loadScenarios().stages) {
    expect(hasAsset(s.spec.backdrop), s.spec.backdrop).toBe(true)
    for (const c of s.spec.cast)
      for (const pose of CAST_POSES)
        expect(hasAsset(`${c.asset}.${pose}`) || hasAsset(c.asset), `${c.asset}.${pose}`).toBe(true)
  }
})

test('every backdrop has its own music and background noise', () => {
  const silent = Object.keys(manifest).filter(
    (id) => id.startsWith('backdrop.') && !sceneSoundOf(id),
  )
  expect(silent).toEqual([])
})

test.each(Object.entries(sceneThemes))('theme %s only plays notes its chords have', (_, theme) => {
  const steps = theme.pluck.length
  expect([theme.bass.length, theme.beat.length]).toEqual([steps, steps])
  const smallest = Math.min(...theme.chords.map((chord) => chord.length))
  for (const step of `${theme.pluck}${theme.bass}`.replaceAll('.', '')) {
    expect(Number(step)).toBeLessThan(smallest)
  }
})
