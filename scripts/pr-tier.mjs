// Review tier of a change from its file paths (see CONTRIBUTING.md).
// 2-tier model: A = self-merge after local CI; B = requires 1 teammate approval.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const TIER_B = [
  /^\.github\//,
  /^\.githooks\//,
  /^scripts\/(ci-local\.sh|merge-pr\.sh|pr-tier\.mjs|check-no-hardcode\.mjs|assets-sync\.mjs)$/,
  /^package\.json$/,
  /^pnpm-lock\.yaml$/,
  /^compose\.ya?ml$/,
  /^infra\//,
  /^services\//,
  /^docs\/SECURITY\.md$/,
  /^packages\/contracts\//,
  /^packages\/scenarios\/rules\.json$/,
  /(^|[/_.-])prompts?([/_.-]|$)/i,
  /(^|[/_.-])(auth|scoring|fsm)([/_.-]|$)|Auth\.|Fsm\.|Scoring\./,
  /(^|\/)migrations?\//,
  /(^|\/)\.env/,
]

const TIER_A = [
  /^docs\//,
  /^[^/]+\.md$/,
  /^apps\/web\//,
  /^packages\/tokens\//,
  /^packages\/assets\/(public\/|manifest\.json|audio-manifest\.json|src\/)/,
  /^scripts\/asset-renames\.json$/,
  /^packages\/scenarios\/(deck|stages)\//,
  /^packages\/i18n\//,
  /\.(test|spec)\.[cm]?[jt]sx?$/,
]

/** @param {string[]} paths @returns {'A' | 'B'} */
export function tierOf(paths) {
  if (paths.length === 0) return 'B'
  if (paths.some((p) => TIER_B.some((r) => r.test(p)))) return 'B'
  if (paths.every((p) => TIER_A.some((r) => r.test(p)))) return 'A'
  return 'B'
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const paths = readFileSync(0, 'utf8').split('\n').filter(Boolean)
  console.log(tierOf(paths))
}
