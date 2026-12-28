import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, onTestFinished, test } from 'vitest'
import {
  findHardcodedColors,
  findHardcodedThai,
  findInternalJargon,
  scanDir,
} from './check-no-hardcode.mjs'

describe('findHardcodedColors', () => {
  test('flags hex, rgb, rgba, hsl, oklch and color-mix literals with line numbers', () => {
    const src = [
      'a { color: #FFD23F; }',
      'b { background: rgba(0, 0, 0, 0.5); }',
      'c { fill: hsl(10 20% 30%); }',
      'd { color: oklch(0.7 0.2 120); }',
      'e { color: color-mix(in srgb, red, blue); }',
    ].join('\n')
    expect(findHardcodedColors(src).map((h) => h.line)).toEqual([1, 2, 3, 4, 5])
  })

  test('flags arbitrary numeric values for token properties but allows layout geometry and vars', () => {
    const src = [
      'a = "border-[3px] p-[13px] text-[15px] rounded-[10px]"',
      'b = "active:translate-x-[-2px]"',
      'c = "shadow-[var(--offset-sm)_var(--color-onair)] border-3"',
      'd = "grid-cols-[1fr_2fr] aspect-[9/16] min-h-[100dvh] max-h-[80vh] z-[60] top-[12%] rotate-[1.5deg]"',
      'e = stages[index] + list[0]',
      'f = /room-[0-9]+/.test(code)',
    ].join('\n')
    expect(findHardcodedColors(src).map((h) => h.match)).toEqual([
      'border-[3px]',
      'p-[13px]',
      'text-[15px]',
      'rounded-[10px]',
      'translate-x-[-2px]',
    ])
  })

  test('ignores comments while preserving reported line numbers', () => {
    const src = [
      '// see PR #123 and replaces border-[3px]',
      '/* block comment #FFD23F',
      '   still comment text-[14px] */',
      'const real = "#14110F"',
    ].join('\n')
    expect(findHardcodedColors(src)).toEqual([{ line: 4, match: '#14110F' }])
  })

  test('accepts token variables and non-color hashes', () => {
    const src = "a { color: var(--color-marquee); }\nconst id = '#app'\nconst n = '#1234567'"
    expect(findHardcodedColors(src)).toEqual([])
  })
})

describe('scanDir', () => {
  test('reports offending files, accepts single file path, and ignores tests and other extensions', () => {
    const root = mkdtempSync(join(tmpdir(), 'nohc-'))
    onTestFinished(() => rmSync(root, { recursive: true }))
    mkdirSync(join(root, 'ui'))
    const card = join(root, 'ui', 'Card.tsx')
    writeFileSync(card, 'const s = { color: "#14110F" }')
    writeFileSync(join(root, 'ui', 'Card.test.tsx'), 'const fixture = "#14110F"')
    writeFileSync(join(root, 'ui', 'ok.css'), '.a { color: var(--color-ink); }')
    writeFileSync(join(root, 'notes.md'), '#14110F')
    expect(scanDir(root).map((h) => h.file)).toEqual([card])
    expect(scanDir(card).map((h) => h.file)).toEqual([card])
  })

  test('missing path has nothing to scan', () => {
    expect(scanDir(join(tmpdir(), 'does-not-exist-nohc'))).toEqual([])
  })

  test('flags hardcoded Thai UI copy outside comments while allowing fakeRoom.ts dev fixtures', () => {
    const src = ['// คำอธิบายโค้ดภาษาไทยใน comment ได้', 'const label = "เริ่มเกมเลย"'].join('\n')
    expect(findHardcodedThai(src)).toEqual([{ line: 2, match: 'เริ่มเกมเลย' }])

    const root = mkdtempSync(join(tmpdir(), 'nohc-i18n-'))
    onTestFinished(() => rmSync(root, { recursive: true }))
    const page = join(root, 'Page.tsx')
    writeFileSync(page, 'export const Page = () => <h1>เลือกตอน</h1>')
    writeFileSync(join(root, 'fakeRoom.ts'), 'export const demo = "บอส"')
    writeFileSync(join(root, 'Page.test.tsx'), 'const expected = "เลือกตอน"')

    const hits = scanDir(root)
    expect(hits).toHaveLength(1)
    expect(hits[0]?.file).toBe(page)
    expect(hits[0]?.kind).toBe('i18n')
  })

  test('flags leaked internal dev/ADR/ticket/vendor jargon in i18n JSON values while ignoring JSON keys and consumer brand copy', () => {
    const json = JSON.stringify(
      {
        sse: {
          reconnecting: 'Reconnecting automatically...',
          badSse: 'Syncing via SSE',
        },
        badTicket: '[GP-04 Slot] placeholder',
        badAdr: 'Follows ADR-008 silence',
        badFake: 'Preview (?fake=1)',
        badEnv: 'Requires VOICE_MODE=soniox on server',
        badVendor: 'Sign in with Better Auth and Soniox',
        okStripe: 'Secure checkout by Stripe',
      },
      null,
      2,
    )
    expect(findInternalJargon(json).map((h) => h.match)).toEqual([
      'SSE',
      '[GP-04 Slot]',
      'ADR-008',
      '?fake=1',
      'VOICE_MODE',
      'Better Auth',
      'Soniox',
    ])

    const root = mkdtempSync(join(tmpdir(), 'nohc-jargon-'))
    onTestFinished(() => rmSync(root, { recursive: true }))
    const msg = join(root, 'common.json')
    writeFileSync(msg, json)
    const hits = scanDir(root)
    expect(hits.every((h) => h.kind === 'jargon')).toBe(true)
    expect(hits.length).toBe(7)
  })
})
