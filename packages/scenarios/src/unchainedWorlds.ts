import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CreatedStory, type Locale, type StoryCapabilities } from '@ep/contracts'

export type UnchainedCategory =
  'solo-micro' | 'solo-deep' | 'saga' | 'coop-2p' | 'duel-1v1' | 'party' | 'social-deduction'

export interface UnchainedWorldEntry {
  id: string
  number: number
  category: UnchainedCategory
  difficulty?: 1 | 2 | 3 | 4 | 5
  minutes: number
  boxStyle: string
  actorKind: string
  challengeKind: string
  follows: string | null
  capabilities: StoryCapabilities
  stories: Record<Locale, CreatedStory>
}

const CATALOG_DIR = fileURLToPath(new URL('../catalog/unchained', import.meta.url))
let cached: readonly UnchainedWorldEntry[] | null = null

export function loadUnchainedWorlds(): readonly UnchainedWorldEntry[] {
  if (cached) return cached
  const files = readdirSync(CATALOG_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort()
  cached = files.flatMap(
    (file) => JSON.parse(readFileSync(join(CATALOG_DIR, file), 'utf8')) as UnchainedWorldEntry[],
  )
  return cached
}

/** Retrieves a validated CreatedStory for any of the 50 Unchained Worlds games in TH or EN. */
export function getUnchainedWorld(id: string, locale: Locale): CreatedStory | null {
  const entry = loadUnchainedWorlds().find((item) => item.id === id)
  if (!entry) return null
  return CreatedStory.parse(entry.stories[locale])
}

export function listUnchainedWorldIds(): string[] {
  return loadUnchainedWorlds().map(({ id }) => id)
}
