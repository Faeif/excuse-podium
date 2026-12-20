import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const SCANNED_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.css'])
const TEST_FILE = /\.(test|spec)\.[cm]?[jt]sx?$/
const COLOR_LITERAL =
  /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b(?![0-9a-fA-F])|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|color-mix)\(/g
// Block arbitrary numeric literals for design-token properties (text, radius, border, shadow, spacing),
// while allowing layout geometry (grid-cols, aspect, min-h, max-h, z, top/left, rotate, flex, basis) and var(--token).
const ARBITRARY_TOKEN_NUMBER =
  /\b(?:text|rounded(?:-[trblse]{1,2})?|border(?:-[trblxyse])?|shadow|p[trblxyse]?|m[trblxyse]?|gap(?:-[xy])?|space-[xy]|translate-[xy]|ring|outline)-\[-?\.?\d[^\]]*\]/g

/** Strip JS/CSS comments while preserving line count so reported line numbers stay exact.
 * @param {string} text
 */
function stripComments(text) {
  let out = ''
  let i = 0
  let quote = ''
  while (i < text.length) {
    const ch = text[i]
    const next = text[i + 1]
    if (quote) {
      out += ch
      if (ch === '\\' && next !== undefined) {
        out += next
        i += 2
        continue
      }
      if (ch === quote) quote = ''
      i += 1
      continue
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch
      out += ch
      i += 1
      continue
    }
    if (ch === '/' && next === '/') {
      while (i < text.length && text[i] !== '\n') i += 1
      continue
    }
    if (ch === '/' && next === '*') {
      i += 2
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) {
        if (text[i] === '\n') out += '\n'
        i += 1
      }
      i += 2
      continue
    }
    out += ch
    i += 1
  }
  return out
}

/** @param {string} text */
export function findHardcodedColors(text) {
  return stripComments(text)
    .split('\n')
    .flatMap((content, i) =>
      [...content.matchAll(COLOR_LITERAL), ...content.matchAll(ARBITRARY_TOKEN_NUMBER)].map(
        (m) => ({
          line: i + 1,
          match: m[0],
        }),
      ),
    )
}

/** @param {string} target @returns {{ file: string, line: number, match: string }[]} */
export function scanDir(target) {
  if (!existsSync(target)) return []
  const st = statSync(target)
  if (st.isFile()) {
    const name = basename(target)
    if (!SCANNED_EXTENSIONS.has(extname(name)) || TEST_FILE.test(name)) return []
    return findHardcodedColors(readFileSync(target, 'utf8')).map((hit) => ({
      file: target,
      ...hit,
    }))
  }
  return readdirSync(target, { withFileTypes: true }).flatMap((entry) => {
    const path = join(target, entry.name)
    if (entry.isDirectory()) return scanDir(path)
    if (!SCANNED_EXTENSIONS.has(extname(entry.name)) || TEST_FILE.test(entry.name)) return []
    return findHardcodedColors(readFileSync(path, 'utf8')).map((hit) => ({ file: path, ...hit }))
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const hits = process.argv.slice(2).flatMap(scanDir)
  for (const h of hits)
    console.error(`${h.file}:${h.line}  ${h.match}  → use a token from @ep/tokens`)
  if (hits.length > 0) process.exit(1)
}
