import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const SCANNED_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.css'])
const COLOR_LITERAL =
  /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b(?![0-9a-fA-F])|\b(?:rgba?|hsla?)\(/g
// Tailwind arbitrary values that start with a number, e.g. border-[3px], w-[460px]; var(--token) stays allowed
const ARBITRARY_NUMBER = /\b[a-z][a-z-]*-\[-?\.?\d[^\]]*\]/g

/** @param {string} text */
export function findHardcodedColors(text) {
  return text.split('\n').flatMap((content, i) =>
    [...content.matchAll(COLOR_LITERAL), ...content.matchAll(ARBITRARY_NUMBER)].map((m) => ({
      line: i + 1,
      match: m[0],
    })),
  )
}

/** @param {string} dir @returns {{ file: string, line: number, match: string }[]} */
export function scanDir(dir) {
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return scanDir(path)
    if (!SCANNED_EXTENSIONS.has(extname(entry.name))) return []
    return findHardcodedColors(readFileSync(path, 'utf8')).map((hit) => ({ file: path, ...hit }))
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const hits = process.argv.slice(2).flatMap(scanDir)
  for (const h of hits)
    console.error(`${h.file}:${h.line}  ${h.match}  → use a token from @ep/tokens`)
  if (hits.length > 0) process.exit(1)
}
