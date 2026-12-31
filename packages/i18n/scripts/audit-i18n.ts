import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const MESSAGES_DIR = join(__dirname, '..', 'messages')
const SOURCE_LOCALE = 'th'
const PLACEHOLDER_RE = /\{\{[a-zA-Z0-9_.-]+\}\}/g
const THAI_RE = /[\u0e00-\u0e7f]/

function flattenStrings(
  obj: unknown,
  prefix = '',
  out: Record<string, string> = {},
): Record<string, string> {
  if (typeof obj === 'string') {
    out[prefix] = obj
    return out
  }
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      flattenStrings(obj[i], `${prefix}[${i}]`, out)
    }
    return out
  }
  if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      flattenStrings(v, prefix ? `${prefix}.${k}` : k, out)
    }
  }
  return out
}

function placeholdersOf(text: string): string[] {
  return [...(text.match(PLACEHOLDER_RE) ?? [])].sort()
}

/** Generates +35% expanded pseudo-localized string to stress-test button/pill/mobile overflow. */
export function pseudoLocalize(text: string): string {
  const parts = text.split(/(\{\{[^}]+\}\})/g)
  const expanded = parts
    .map((part) => {
      if (part.startsWith('{{') && part.endsWith('}}')) return part
      const pad = Math.max(0, Math.ceil(part.trim().length * 0.35))
      return pad > 0 ? `${part}${'~'.repeat(Math.min(pad, 18))}` : part
    })
    .join('')
  return `[${expanded}]`
}

function main() {
  const args = new Set(process.argv.slice(2))
  const strictThaiLeak = args.has('--strict-thai')
  const showPseudoSample = args.has('--pseudo-sample')

  const locales = readdirSync(MESSAGES_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort()

  const sourceFiles = readdirSync(join(MESSAGES_DIR, SOURCE_LOCALE))
    .filter((f) => f.endsWith('.json'))
    .sort()

  let hasErrors = false
  let totalSourceKeys = 0
  const sourceCache = new Map<string, Record<string, string>>()

  for (const file of sourceFiles) {
    const raw = JSON.parse(readFileSync(join(MESSAGES_DIR, SOURCE_LOCALE, file), 'utf8'))
    const flat = flattenStrings(raw)
    sourceCache.set(file, flat)
    totalSourceKeys += Object.keys(flat).length
  }

  console.log(
    `Source locale '${SOURCE_LOCALE}': ${sourceFiles.length} namespaces, ${totalSourceKeys} string leaves`,
  )

  for (const locale of locales) {
    if (locale === SOURCE_LOCALE) continue
    let missing = 0
    let extra = 0
    let empty = 0
    let badPlaceholders = 0
    let badNfc = 0
    let thaiLeaks = 0

    for (const file of sourceFiles) {
      const src = sourceCache.get(file)
      if (!src) continue
      let target: Record<string, string>
      try {
        target = flattenStrings(JSON.parse(readFileSync(join(MESSAGES_DIR, locale, file), 'utf8')))
      } catch {
        console.error(`  [${locale}] MISSING FILE: ${file}`)
        missing += Object.keys(src).length
        hasErrors = true
        continue
      }

      for (const [key, srcVal] of Object.entries(src)) {
        if (!(key in target)) {
          missing += 1
          continue
        }
        const val = target[key]
        if (val === undefined) continue
        if (!val.trim()) empty += 1
        if (val !== val.normalize('NFC')) badNfc += 1
        if (JSON.stringify(placeholdersOf(srcVal)) !== JSON.stringify(placeholdersOf(val))) {
          badPlaceholders += 1
          console.error(`  [${locale}] PLACEHOLDER MISMATCH in ${file}:${key}`)
        }
        if (THAI_RE.test(val)) thaiLeaks += 1
      }
      for (const key of Object.keys(target)) {
        if (!(key in src)) extra += 1
      }
    }

    const ok =
      missing === 0 &&
      extra === 0 &&
      empty === 0 &&
      badPlaceholders === 0 &&
      badNfc === 0 &&
      (!strictThaiLeak || thaiLeaks === 0)
    if (!ok) hasErrors = true

    console.log(
      `  [${locale}] status=${ok ? 'PASS' : 'FAIL'} missing=${missing} extra=${extra} empty=${empty} placeholders=${badPlaceholders} nfc=${badNfc} thaiLeaks=${thaiLeaks}`,
    )
  }

  if (showPseudoSample) {
    const common = sourceCache.get('common.json') ?? {}
    const sampleKeys = Object.keys(common).slice(0, 5)
    console.log('\nPseudo-localization (+35%) overflow test samples:')
    for (const k of sampleKeys) {
      const sample = common[k]
      if (sample !== undefined) console.log(`  ${k}: ${pseudoLocalize(sample)}`)
    }
  }

  if (hasErrors) process.exit(1)
}

main()
