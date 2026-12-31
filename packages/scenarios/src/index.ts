export * from './clip.ts'
export * from './community.ts'
export * from './draw.ts'

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  CastPersona,
  DeckContent,
  EpisodeV2,
  GameRules,
  LOCALES,
  type Locale,
  StageContent,
  StageSpec,
} from '@ep/contracts'
import { z } from 'zod'

export * from './cases.ts'
export * from './catalog.ts'
export * from './catalogRoom.ts'
export * from './penNames.ts'
export * from './plans.ts'
export * from './plays.ts'
export * from './prompts.ts'
export * from './sagaCompiler.ts'
export * from './sagas/index.ts'
export * from './skills.ts'
export * from './soloStory.ts'
export * from './spend.ts'
export * from './storyChat.ts'
export * from './storyCopy.ts'
export * from './unchainedCatalog.ts'
export * from './unchainedWorlds.ts'
export * from './voices.ts'
export * from './weeklyPrompts.ts'
export const SCENARIOS_DIR = fileURLToPath(new URL('..', import.meta.url))

const legacyStage = StageSpec.safeExtend({
  storyBoard: z.never().optional(),
  status: z.never().optional(),
  shareSlug: z.never().optional(),
})
const StagePack = z.union([EpisodeV2, legacyStage])

export type Stage = {
  spec: z.infer<typeof StagePack>
  content: Partial<Record<Locale, StageContent>>
  /** Server only: the web app must never bundle these, they hold the secrets players dig for. */
  personas: Record<string, CastPersona>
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
    const thTwists = stage.content.th?.twists?.map((twist) => twist.id)
    const curTwists = c.twists?.map((twist) => twist.id)
    if (thTwists && JSON.stringify(curTwists) !== JSON.stringify(thTwists))
      errors.push(`${where}: twists must match th.json twist ids in order`)
    return errors
  })
}

export function loadScenarios(dir = SCENARIOS_DIR): Scenarios {
  const stagesDir = join(dir, 'stages')
  const stages = readdirSync(stagesDir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e): Stage => {
      const stageDir = join(stagesDir, e.name)
      const spec = readJson(StagePack, join(stageDir, 'stage.json'))
      if (spec.id !== e.name) throw new Error(`${stageDir}: id "${spec.id}" must equal folder name`)
      return {
        spec,
        content: readLocales(StageContent, stageDir),
        personas: readJson(z.record(z.string(), CastPersona), join(stageDir, 'cast.json')),
      }
    })
  const errors = stages.flatMap(crossCheck)
  const stageIds = new Set(stages.map(({ spec }) => spec.id))
  for (const { spec } of stages) {
    for (const block of spec.storyBoard ?? []) {
      if (block.stageId && !stageIds.has(block.stageId)) {
        errors.push(`stage ${spec.id}, block ${block.id}: unknown stage ${block.stageId}`)
      }
    }
  }
  for (const { spec, content } of stages) {
    const missing = LOCALES.filter((locale) => !content[locale])
    if (missing.length) errors.push(`stage ${spec.id}: no text in ${missing.join(', ')}`)
  }
  if (errors.length) throw new Error(errors.join('\n'))
  return {
    rules: readJson(GameRules, join(dir, 'rules.json')),
    deck: readLocales(DeckContent, join(dir, 'deck')),
    stages,
  }
}
