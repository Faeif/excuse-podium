import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadScenarios } from '@ep/scenarios'
import { expect, test } from 'vitest'
import manifest from './manifest.json' with { type: 'json' }
import { assetPath, hasAsset } from './src/index.ts'

const ROOT = fileURLToPath(new URL('.', import.meta.url))

test('every manifest rendition exists on disk', () => {
  for (const entry of Object.values(manifest))
    for (const rel of Object.values(entry.src)) expect(existsSync(ROOT + rel), rel).toBe(true)
})

test('assetPath picks the smallest rendition that is wide enough', () => {
  expect(assetPath('sticker.mic', 200)).toMatch(/@256\.webp$/)
  expect(assetPath('sticker.mic', 64)).toMatch(/@128\.webp$/)
  expect(assetPath('sticker.mic', 9999)).toMatch(/@256\.webp$/)
})

test('every stage backdrop exists; cast art still missing is exactly the known list', () => {
  const { stages } = loadScenarios()
  for (const s of stages) expect(hasAsset(s.spec.backdrop), s.spec.backdrop).toBe(true)
  const missingCast = stages.flatMap((s) =>
    s.spec.cast.map((c) => c.asset).filter((a) => !hasAsset(`${a}.neutral`)),
  )
  expect(missingCast.sort()).toEqual(
    [
      'cast.fantasy-throne.king',
      'cast.fantasy-throne.mage',
      'cast.fantasy-throne.pawn-uncle',
      'cast.office-meeting.hr-head',
      'cast.office-meeting.senior-hype',
      'cast.office-meeting.vip-client',
    ].sort(),
  )
})
