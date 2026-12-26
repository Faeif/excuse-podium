import { readFileSync } from 'node:fs'
import { CreatedStory } from '@ep/contracts'
import { Extras } from '../src/plays.ts'

const pick = (v: any, l: string): any =>
  Array.isArray(v)
    ? v.map((x) => pick(x, l))
    : v && typeof v === 'object'
      ? 'th' in v && 'en' in v && Object.keys(v).length === 2
        ? v[l]
        : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, pick(x, l)]))
      : v
const { hints, leadsTo, ...file } = JSON.parse(readFileSync(process.argv[2] as string, 'utf8'))
for (const locale of ['th', 'en']) {
  const r = CreatedStory.safeParse({ ...pick(file, locale), locale })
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
