// Review tier of a change from its file paths (see CONTRIBUTING.md). Reads paths on stdin, prints A, B or C.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const TIER_C = [
  /^\.github\//,
  /^\.githooks\//,
  /^scripts\/(ci-local\.sh|merge-pr\.sh|pr-tier\.mjs)$/,
  /^infra\//,
  /^docs\/SECURITY\.md$/,
  /^packages\/contracts\//,
  /^packages\/scenarios\/rules\.json$/,
  /prompts?[./]/,
  /(^|\/)(auth|scoring|fsm)(\/|\.|-)/,
  /(^|\/)migrations?\//,
  /(^|\/)\.env/,
]
const TIER_A = [
  /^docs\//,
  /^[^/]+\.md$/,
  /^packages\/assets\/(public\/|manifest\.json)/,
  /^scripts\/asset-renames\.json$/,
  /^packages\/scenarios\/(deck|stages)\//,
  /^packages\/i18n\/messages\//,
]

/** @param {string[]} paths @returns {'A' | 'B' | 'C'} */
export function tierOf(paths) {
  if (paths.some((p) => TIER_C.some((r) => r.test(p)))) return 'C'
  if (paths.every((p) => TIER_A.some((r) => r.test(p)))) return 'A'
  return 'B'
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const paths = readFileSync(0, 'utf8').split('\n').filter(Boolean)
  console.log(tierOf(paths))
}
