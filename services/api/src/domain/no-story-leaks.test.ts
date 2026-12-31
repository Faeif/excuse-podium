import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(import.meta.dirname, '..', '..', '..', '..')

const SCAN_DIRS = ['packages/contracts/src', 'services/api/src', 'apps/web/src']

const FORBIDDEN_STORY_LEAKS = [
  'Kael',
  'คาเอล',
  'Zero-Mana Swordsman',
  'SAGA_VOICE_BY_SPEAKER',
  'ไม่มีมานาแม้แต่หยดเดียว',
  'saga-01-astra-academy',
  'selena:',
  'scarlet:',
  'vivienne:',
  'mirelle:',
  'caspian:',
]

function walkSourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    const st = statSync(full)
    if (st.isDirectory()) {
      walkSourceFiles(full, out)
    } else if (/\.(ts|tsx)$/.test(entry) && !/\.test\.(ts|tsx)$/.test(entry)) {
      out.push(full)
    }
  }
  return out
}

describe('platform layer story leak guard', () => {
  it('contains zero hardcoded flagship character or story literals', () => {
    const violations: string[] = []
    for (const relDir of SCAN_DIRS) {
      for (const file of walkSourceFiles(join(ROOT, relDir))) {
        const text = readFileSync(file, 'utf8')
        const lines = text.split('\n')
        for (let i = 0; i < lines.length; i += 1) {
          const line = lines[i] ?? ''
          for (const token of FORBIDDEN_STORY_LEAKS) {
            if (line.includes(token)) {
              violations.push(`${relative(ROOT, file)}:${i + 1} contains "${token}"`)
            }
          }
        }
      }
    }
    expect(violations).toEqual([])
  })
})
