import type { CreatedStory, Locale } from '@ep/contracts'
import { getCase } from './cases.ts'
import { getPlay } from './plays.ts'
import { getStageStory } from './stageStory.ts'
import { getUnchainedWorld } from './unchainedWorlds.ts'

/** A built-in story in the creators' format, so anyone can start from one and change it. */
export function copyWrittenStory(id: string, locale: Locale): CreatedStory | null {
  return (
    getPlay(id, locale)?.story ??
    getCase(id, locale) ??
    getUnchainedWorld(id, locale) ??
    getStageStory(id, locale)
  )
}
