import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const SCANNED_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.css'])
const TEST_FILE = /\.(test|spec)\.[cm]?[jt]sx?$/
const THAI_UI_COPY_ALLOWLIST = new Set(['fakeRoom.ts'])
const COLOR_LITERAL =
  /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b(?![0-9a-fA-F])|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|color-mix)\(/g
// Block arbitrary numeric literals for design-token properties (text, radius, border, shadow, spacing),
// while allowing layout geometry (grid-cols, aspect, min-h, max-h, z, top/left, rotate, flex, basis) and var(--token).
const ARBITRARY_TOKEN_NUMBER =
  /\b(?:text|rounded(?:-[trblse]{1,2})?|border(?:-[trblxyse])?|shadow|p[trblxyse]?|m[trblxyse]?|gap(?:-[xy])?|space-[xy]|translate-[xy]|ring|outline)-\[-?\.?\d[^\]]*\]/g
const THAI_TEXT_LITERAL = /[\u0E00-\u0E7F]+/g
const RAW_STUDIO_SELECT = /<select\b/g
// Block internal engineering/dev jargon from leaking into user-facing @ep/i18n message values.
const INTERNAL_UI_JARGON =
  /\b(?:ADR-\d+|GP-\d+|OPS-\d+|AI-\d+|CORE-\d+|DEMO-\d+|VOICE_MODE|LLM_MODE|LIVE_MODE|CREATE_MODE|PLAY_MODES|Better Auth|Soniox|LiveKit|OpenRouter|PgBouncer|PostgreSQL|Postgres|Redis|WebRTC|SSE|Cloud Run|Proxmox|K3s|Tailscale|Purist|Full-Duplex|Teammate slot|TODO|FIXME)\b|\??fake=1\b|\[[^\]]*\bSlot\b[^\]]*\]|\bFake\s+(?:Room|Phone)\b/g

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

/** Detect hardcoded Thai UI copy in `apps/web/src` outside comments.
 * @param {string} text
 */
export function findHardcodedThai(text) {
  return stripComments(text)
    .split('\n')
    .flatMap((content, i) => {
      const m = content.match(THAI_TEXT_LITERAL)
      return m ? [{ line: i + 1, match: m[0] }] : []
    })
}

/** Detect leaked internal dev/engineering jargon inside user-facing i18n JSON values.
 * @param {string} text
 */
export function findInternalJargon(text) {
  const hits = []
  const lines = text.split('\n')
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? ''
    // Extract string values only (never JSON object keys like "sse" or "emptySlot")
    const valMatch =
      line.match(/:\s*"((?:\\.|[^"\\])*)"/) ?? line.match(/^\s*"((?:\\.|[^"\\])*)"\s*,?\s*$/)
    if (!valMatch?.[1]) continue
    for (const m of valMatch[1].matchAll(INTERNAL_UI_JARGON)) {
      hits.push({ line: i + 1, match: m[0] })
    }
  }
  return hits
}

/** @param {string} target @returns {{ file: string, line: number, match: string, kind: 'token' | 'i18n' | 'jargon' | 'select' }[]} */
export function scanDir(target) {
  if (!existsSync(target)) return []
  const st = statSync(target)
  if (st.isFile()) {
    const name = basename(target)
    const ext = extname(name)
    if (ext === '.json') {
      const content = readFileSync(target, 'utf8')
      return findInternalJargon(content).map((hit) => ({
        file: target,
        kind: /** @type {const} */ ('jargon'),
        ...hit,
      }))
    }
    if (!SCANNED_EXTENSIONS.has(ext) || TEST_FILE.test(name)) return []
    const content = readFileSync(target, 'utf8')
    const tokenHits = findHardcodedColors(content).map((hit) => ({
      file: target,
      kind: /** @type {const} */ ('token'),
      ...hit,
    }))
    const thaiHits = THAI_UI_COPY_ALLOWLIST.has(name)
      ? []
      : findHardcodedThai(content).map((hit) => ({
          file: target,
          kind: /** @type {const} */ ('i18n'),
          ...hit,
        }))
    const enforceZeroNativeSelect =
      target.includes('/features/studio/') || name === 'CreatePage.tsx'
    const selectHits = enforceZeroNativeSelect
      ? stripComments(content)
          .split('\n')
          .flatMap((lineText, i) =>
            [...lineText.matchAll(RAW_STUDIO_SELECT)].map((m) => ({
              file: target,
              kind: /** @type {const} */ ('select'),
              line: i + 1,
              match: m[0],
            })),
          )
      : []
    return [...tokenHits, ...thaiHits, ...selectHits]
  }
  return readdirSync(target, { withFileTypes: true }).flatMap((entry) => {
    const path = join(target, entry.name)
    if (entry.isDirectory()) return scanDir(path)
    const ext = extname(entry.name)
    if (ext === '.json') return scanDir(path)
    if (!SCANNED_EXTENSIONS.has(ext) || TEST_FILE.test(entry.name)) return []
    return scanDir(path)
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const hits = process.argv.slice(2).flatMap(scanDir)
  for (const h of hits) {
    const hint =
      h.kind === 'i18n'
        ? 'move UI copy to @ep/i18n and render via t(...)'
        : h.kind === 'jargon'
          ? 'remove internal dev/ADR/ticket/vendor jargon from user-facing UI copy'
          : h.kind === 'select'
            ? 'use <ObsidianSelect /> instead of native <select> in Studio/Create'
            : 'use a token from @ep/tokens'
    console.error(`${h.file}:${h.line}  ${h.match}  → ${hint}`)
  }
  if (hits.length > 0) process.exit(1)
}
