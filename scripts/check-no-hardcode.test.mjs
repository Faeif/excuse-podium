import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { findHardcodedColors, scanDir } from './check-no-hardcode.mjs'

describe('findHardcodedColors', () => {
  test('flags hex, rgb, rgba and hsl literals with line numbers', () => {
    const src =
      'a { color: #FFD23F; }\nb { background: rgba(0, 0, 0, 0.5); }\nc { fill: hsl(10 20% 30%); }'
    expect(findHardcodedColors(src).map((h) => h.line)).toEqual([1, 2, 3])
  })

  test('accepts token variables and non-color hashes', () => {
    const src = "a { color: var(--ep-marquee); }\nconst id = '#app'\nconst n = '#1234567'"
    expect(findHardcodedColors(src)).toEqual([])
  })
})

describe('scanDir', () => {
  test('reports offending files and ignores other extensions', () => {
    const root = mkdtempSync(join(tmpdir(), 'nohc-'))
    mkdirSync(join(root, 'ui'))
    writeFileSync(join(root, 'ui', 'Card.tsx'), 'const s = { color: "#14110F" }')
    writeFileSync(join(root, 'ui', 'ok.css'), '.a { color: var(--ep-ink); }')
    writeFileSync(join(root, 'notes.md'), '#14110F')
    expect(scanDir(root).map((h) => h.file)).toEqual([join(root, 'ui', 'Card.tsx')])
  })

  test('missing directory has nothing to scan', () => {
    expect(scanDir(join(tmpdir(), 'does-not-exist-nohc'))).toEqual([])
  })
})
