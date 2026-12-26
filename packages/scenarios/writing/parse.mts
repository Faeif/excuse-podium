import { readFileSync } from 'node:fs'
import { CreatedStory } from '@ep/contracts'
import { Extras } from '../src/plays.ts'

const pick = (v: unknown, l: 'th' | 'en'): unknown => {
  if (Array.isArray(v)) return v.map((x) => pick(x, l))
  if (v && typeof v === 'object') {
    const obj = v as Record<string, unknown>
    if ('th' in obj && 'en' in obj && Object.keys(obj).length === 2) return obj[l]
    return Object.fromEntries(Object.entries(obj).map(([k, x]) => [k, pick(x, l)]))
  }
  return v
}
const { hints, leadsTo, ...file } = JSON.parse(readFileSync(process.argv[2] as string, 'utf8'))
for (const locale of ['th', 'en'] as const) {
  const r = CreatedStory.safeParse({ ...(pick(file, locale) as Record<string, unknown>), locale })
  const e = Extras.safeParse(pick({ hints, leadsTo }, locale))
  if (!e.success) {
    console.error('hints or leads_to:', JSON.stringify(e.error.issues.slice(0, 6), null, 1))
    process.exit(1)
  }
  if (!r.success) {
    console.error(JSON.stringify(r.error.issues.slice(0, 6), null, 1))
    process.exit(1)
  }
}
