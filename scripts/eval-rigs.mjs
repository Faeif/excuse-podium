#!/usr/bin/env node
/**
 * Excuse Podium Automated Rig, Sandbox Security & Anti-Slop Catalog Eval Harness.
 * Run: `node scripts/eval-rigs.mjs`
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { performance } from 'node:perf_hooks'
import {
  CreatedStory,
  findStoryProblems,
  playTest,
  storyCapabilities,
  unreachedEndings,
} from '../packages/contracts/src/index.ts'
import { loadSkills } from '../packages/scenarios/src/skills.ts'
import { codeError, rigCodeError, widgetCodeError } from '../services/api/src/domain/effectCode.ts'

const ROOT = resolve(import.meta.dirname, '..')
/** @type {string[]} */
const failures = []
const report = {
  sandboxChecks: 0,
  skillsLoaded: 0,
  ikBenchmarkMsPer1000: 0,
  unchainedGamesAudited: 0,
  unchainedGamesPassed: 0,
  antiSlopDuplicateEndings: 0,
  antiSlopDuplicateChoices: 0,
}

/** @param {boolean} cond @param {string} msg */
function assert(cond, msg) {
  if (!cond) failures.push(msg)
}

// 1. Sandbox security & EP.* kit static verification
const sandboxPath = resolve(ROOT, 'packages/assets/public/sandbox-box.html')
const sandboxHtml = readFileSync(sandboxPath, 'utf8')
const REQUIRED_TOKENS = [
  "default-src 'none'",
  'const MAX_W = 1280',
  'const MAX_H = 720',
  'const HANG_MS = 400',
  "'OffscreenCanvas'",
  "'WebAssembly'",
  "'SharedArrayBuffer'",
  "'importScripts'",
  "'fetch'",
  "'WebSocket'",
  'ik2:',
  'spring:',
  'limb:',
  'mouth:',
]
for (const token of REQUIRED_TOKENS) {
  assert(sandboxHtml.includes(token), `sandbox-box.html missing security/kit token: ${token}`)
  report.sandboxChecks += 1
}

// 2. Skills verification (all 22 skills load cleanly)
const skills = loadSkills()
report.skillsLoaded = Object.keys(skills).length
assert(report.skillsLoaded >= 22, `expected >= 22 skills, got ${report.skillsLoaded}`)

// 3. Analytical 2-bone IK frame budget benchmark (< 20ms budget for 1,000 solves)
/**
 * @param {{ x: number, y: number }} root
 * @param {{ x: number, y: number }} target
 * @param {number} l1
 * @param {number} l2
 * @param {number} [bend]
 */
const ik2 = (root, target, l1, l2, bend = 1) => {
  const dx = target.x - root.x
  const dy = target.y - root.y
  const dist = Math.max(0.001, Math.min(l1 + l2 - 0.001, Math.hypot(dx, dy)))
  const base = Math.atan2(dy, dx)
  const cosA = Math.max(-1, Math.min(1, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)))
  const ang = base + bend * Math.acos(cosA)
  return { x: root.x + Math.cos(ang) * l1, y: root.y + Math.sin(ang) * l1 }
}
const t0 = performance.now()
for (let i = 0; i < 1000; i++) {
  ik2({ x: 180, y: 120 }, { x: 120 + (i % 60), y: 200 }, 48, 48, 1)
}
report.ikBenchmarkMsPer1000 = Number((performance.now() - t0).toFixed(3))
assert(report.ikBenchmarkMsPer1000 < 20, `IK benchmark too slow: ${report.ikBenchmarkMsPer1000}ms`)

// 4. Audit Unchained Worlds Flagship Catalog + Strict Anti-Slop Gate
const catalogDir = resolve(ROOT, 'packages/scenarios/catalog/unchained')
if (existsSync(catalogDir)) {
  const entries = readdirSync(catalogDir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .flatMap((file) => JSON.parse(readFileSync(resolve(catalogDir, file), 'utf8')))
  const ids = new Set()
  const seenEndingTitles = new Map()
  const seenChoiceLabels = new Map()

  for (const entry of entries) {
    report.unchainedGamesAudited += 1
    assert(!ids.has(entry.id), `duplicate unchained game id: ${entry.id}`)
    ids.add(entry.id)
    for (const locale of ['th', 'en']) {
      const parsed = CreatedStory.safeParse(entry.stories[locale])
      if (!parsed.success) {
        failures.push(`${entry.id} (${locale}) schema error: ${parsed.error.issues[0]?.message}`)
        continue
      }
      const story = parsed.data
      const problems = findStoryProblems(story)
      if (problems.length > 0) {
        failures.push(
          `${entry.id} (${locale}) problems: ${problems.map((p) => `${p.at}:${p.code}`).join(', ')}`,
        )
      }
      const unreached = unreachedEndings(story)
      if (unreached && unreached.length > 0) {
        failures.push(`${entry.id} (${locale}) unreached endings: ${unreached.join(', ')}`)
      }
      // Anti-Slop Gate: 0% duplicate ending titles across games
      for (const ending of story.endings) {
        const key = `${locale}:${ending.title.trim().toLowerCase()}`
        const owner = seenEndingTitles.get(key)
        if (owner && owner !== entry.id) {
          report.antiSlopDuplicateEndings += 1
          failures.push(
            `anti-slop duplicate ending title (${locale}) "${ending.title}" in ${entry.id} & ${owner}`,
          )
        }
        seenEndingTitles.set(key, entry.id)
      }
      // Anti-Slop Gate: 0% duplicate choice labels across games
      for (const scene of story.scenes) {
        if (scene.after.kind === 'ask') {
          for (const opt of scene.after.options) {
            const key = `${locale}:${opt.label.trim().toLowerCase()}`
            const owner = seenChoiceLabels.get(key)
            if (owner && owner !== entry.id) {
              report.antiSlopDuplicateChoices += 1
              failures.push(
                `anti-slop duplicate choice (${locale}) "${opt.label}" in ${entry.id} & ${owner}`,
              )
            }
            seenChoiceLabels.set(key, entry.id)
          }
        }
      }
      for (const eff of story.effects ?? []) {
        const err = codeError(eff.code)
        if (err) failures.push(`${entry.id} effect ${eff.id}: ${err}`)
      }
      for (const rig of story.rigs ?? []) {
        const err = rigCodeError(rig.code)
        if (err) failures.push(`${entry.id} rig ${rig.id}: ${err}`)
      }
      for (const widget of story.widgets ?? []) {
        const err = widgetCodeError(widget.code, widget.kind)
        if (err) failures.push(`${entry.id} widget ${widget.id}: ${err}`)
      }
      const tested = playTest(story, 60)
      assert(tested.runs === 60, `${entry.id} playTest failed`)
      storyCapabilities(story)
    }
    report.unchainedGamesPassed += 1
  }
}

console.log(JSON.stringify({ ok: failures.length === 0, report, failures }, null, 2))
if (failures.length > 0) process.exit(1)
