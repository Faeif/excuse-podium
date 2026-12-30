import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  type ActorRig,
  type CreatedStory,
  compileCreatedStory,
  type Locale,
  type OldLie,
  type OwnEffect,
  type SandboxWidget,
  SoloRules,
  type StoryFollows,
  type StoryGraph,
  type StoryRules,
} from '@ep/contracts'
import { getCase } from './cases.ts'
import { CATALOG_DIR, getCatalogEpisodeById } from './catalog.ts'
import { getPlay, type WrittenPlay } from './plays.ts'
import { getStageStory } from './stageStory.ts'
import { getUnchainedWorld } from './unchainedWorlds.ts'

export type SoloStory = StoryGraph & {
  words: { must: readonly string[]; banned: readonly string[] }
  acts: number
  /** Set by the creator of a player-made story; the built-in ones share one set. */
  rules?: StoryRules
  /** Written for this story; its lines name them. */
  effects?: readonly OwnEffect[]
  /** Custom Canvas 2D / Math actor rigs referenced by `visual.kind === 'custom-2d'`. */
  rigs?: readonly ActorRig[]
  /** Interactive minigame and custom device sandbox widgets. */
  widgets?: readonly SandboxWidget[]
  /** What the player may be asked before it begins. */
  oldLies?: readonly OldLie[]
  /** Whom a stuck player can call. */
  helper?: string
  /** The story to go on to when this one is over. */
  leadsTo?: {
    id: string
    title: string
    line: string
    part?: number | undefined
    backdrop?: string | undefined
  }
  /** The part before this one, and how this one opens after each of its endings. */
  follows?: StoryFollows
}

let cachedRules: SoloRules | null = null

export function loadSoloRules(): SoloRules {
  cachedRules ??= SoloRules.parse(
    JSON.parse(readFileSync(join(CATALOG_DIR, 'solo-rules.json'), 'utf8')),
  )
  return cachedRules
}

const compiled = new Map<string, SoloStory>()

/** Nothing when the story does not exist or is not written for one player. */
export function getSoloStory(id: string, locale: Locale): SoloStory | null {
  const key = `${locale}:${id}`
  const known = compiled.get(key)
  if (known !== undefined) return known
  const play = getPlay(id, locale)
  const mystery = play ? null : getCase(id, locale)
  const unchained = play || mystery ? null : getUnchainedWorld(id, locale)
  const fromStage = play || mystery || unchained ? null : getStageStory(id, locale)
  const story = play
    ? { ...createdSoloStory(play.story), leadsTo: nextAfter(id, play, locale) }
    : mystery
      ? createdSoloStory(mystery)
      : unchained
        ? createdSoloStory(unchained)
        : fromStage && createdSoloStory(fromStage)
  if (story) compiled.set(key, story)
  return story
}

function nextAfter(from: string, { leadsTo: { id, line } }: WrittenPlay, locale: Locale) {
  const next = getCatalogEpisodeById(id)
  if (!next) throw new Error(`nothing to go on to: ${id}`)
  const follows = getPlay(id, locale)?.story.follows
  return {
    id,
    line,
    title: locale === 'th' ? next.titleTh : next.titleEn,
    ...(follows?.story === from && { part: follows.part }),
    backdrop: next.chapters[0]?.backdropId,
  }
}

export function createdSoloStory(story: CreatedStory): SoloStory {
  const { words, rules, effects, rigs, widgets, follows } = story
  const oldLies = story.oldLies
    ?.map((lie) => ({ ...lie, ideas: lie.ideas.filter(Boolean) }))
    .filter(({ ask, ideas }) => ask && ideas.length > 0)
  return {
    ...compileCreatedStory(story),
    words,
    acts: 1,
    rules,
    ...(effects && { effects }),
    ...(rigs && { rigs }),
    ...(widgets && { widgets }),
    ...(oldLies?.length && { oldLies }),
    ...(story.helper && { helper: story.helper }),
    ...(follows && { follows }),
  }
}
