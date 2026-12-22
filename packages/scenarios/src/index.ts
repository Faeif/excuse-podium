import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  DeckContent,
  GameRules,
  LOCALES,
  type Locale,
  StageContent,
  StageSpec,
} from '@ep/contracts'
import type { z } from 'zod'

export * from './catalog.ts'
export const SCENARIOS_DIR = fileURLToPath(new URL('..', import.meta.url))

export type Stage = {
  spec: StageSpec
  content: Partial<Record<Locale, StageContent>>
}

export type Scenarios = {
  rules: GameRules
  deck: Partial<Record<Locale, DeckContent>>
  stages: Stage[]
}

function readJson<T>(schema: z.ZodType<T>, path: string): T {
  const parsed = schema.safeParse(JSON.parse(readFileSync(path, 'utf8')))
  if (!parsed.success) throw new Error(`${path}\n${parsed.error.message}`)
  return parsed.data
}

function readLocales<T>(schema: z.ZodType<T>, dir: string): Partial<Record<Locale, T>> {
  return Object.fromEntries(
    LOCALES.filter((l) => existsSync(join(dir, `${l}.json`))).map((l) => [
      l,
      readJson(schema, join(dir, `${l}.json`)),
    ]),
  )
}

function crossCheck(stage: Stage): string[] {
  const { spec } = stage
  const castIds = spec.cast.map((c) => c.id).sort()
  return Object.entries(stage.content).flatMap(([locale, c]) => {
    const where = `stage ${spec.id} (${locale})`
    const errors: string[] = []
    if (JSON.stringify(Object.keys(c.cast).sort()) !== JSON.stringify(castIds))
      errors.push(`${where}: cast names must match stage.json cast ids`)
    if (JSON.stringify(Object.keys(c.situations)) !== JSON.stringify(spec.situations))
      errors.push(`${where}: situations must match stage.json situation ids in order`)
    return errors
  })
}

export function loadScenarios(dir = SCENARIOS_DIR): Scenarios {
  const stagesDir = join(dir, 'stages')
  const stages = readdirSync(stagesDir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e): Stage => {
      const stageDir = join(stagesDir, e.name)
      const spec = readJson(StageSpec, join(stageDir, 'stage.json'))
      if (spec.id !== e.name) throw new Error(`${stageDir}: id "${spec.id}" must equal folder name`)
      return { spec, content: readLocales(StageContent, stageDir) }
    })
  const errors = stages.flatMap(crossCheck)
  const missingSource = stages.filter((s) => !s.content.th).map((s) => s.spec.id)
  if (missingSource.length) errors.push(`missing source locale th: ${missingSource.join(', ')}`)
  if (errors.length) throw new Error(errors.join('\n'))
  return {
    rules: readJson(GameRules, join(dir, 'rules.json')),
    deck: readLocales(DeckContent, join(dir, 'deck')),
    stages,
  }
}
