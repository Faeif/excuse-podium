import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { BranchingStory } from '@ep/contracts'

const STORIES_DIR = fileURLToPath(new URL('../stories', import.meta.url))

/** Server only: stories carry the secrets and endings players are meant to discover. */
export function loadStories(dir = STORIES_DIR): BranchingStory[] {
  return readdirSync(dir)
    .filter((file) => file.endsWith('.json'))
    .sort()
    .map((file) => BranchingStory.parse(JSON.parse(readFileSync(join(dir, file), 'utf8'))))
}
