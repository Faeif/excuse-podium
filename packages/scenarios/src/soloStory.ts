import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  type ActorRig,
  CreatedStory,
  compileCreatedStory,
  FINISH,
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
import { getCatalogSagaPublicEpisode } from './sagas/index.ts'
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
  const fromSaga = play || mystery || unchained || fromStage ? null : getSagaSoloStory(id, locale)
  const story = play
    ? { ...createdSoloStory(play.story), leadsTo: nextAfter(id, play, locale) }
    : mystery
      ? createdSoloStory(mystery)
      : unchained
        ? createdSoloStory(unchained)
        : fromStage
          ? createdSoloStory(fromStage)
          : fromSaga
  if (story) compiled.set(key, story)
  return story
}

/** Bridges registered Catalog Sagas into SoloStory so Inbox DM / character chat resolves every Saga cast member. */
function getSagaSoloStory(id: string, locale: Locale): SoloStory | null {
  const ep = getCatalogSagaPublicEpisode(id)
  if (!ep) return null
  const isTh = locale === 'th'
  const firstChapter = ep.chapters[0]
  const lead = ep.cast[0]
  if (!lead) return null
  const place = firstChapter?.backdropId ?? ep.secondaryBackdropId
  return createdSoloStory(
    CreatedStory.parse({
      locale,
      title: isTh ? ep.titleTh : ep.titleEn,
      tagline: (isTh ? ep.hookTh : ep.hookEn).slice(0, 140),
      synopsis: (isTh ? ep.tropeInspirationTh : ep.tropeInspirationEn).slice(0, 200),
      mood: ep.mood,
      cast: ep.cast.map((member) => ({
        id: member.id,
        name: isTh ? member.nameTh : member.nameEn,
        portrait: member.assetId,
        ...(member.visual ? { visual: member.visual } : {}),
        about: isTh
          ? `${member.titleTh} — ${member.personalityTh}`
          : `${member.titleEn} — ${member.personalityEn}`,
        secret: isTh ? member.secretTipTh : member.secretTipEn,
        speechExamples: [isTh ? member.catchphraseTh : member.catchphraseEn],
      })),
      meters: [
        {
          id: 'bond',
          label: isTh ? ep.relationship.secondaryLabelTh : ep.relationship.secondaryLabelEn,
          start: 2,
          goal: 10,
          look: 'heart',
        },
      ],
      items: [],
      words: { must: [], banned: [] },
      scenes: [
        {
          id: 'saga-dm-root',
          name: isTh
            ? (firstChapter?.locationHeaderTh ?? ep.titleTh)
            : (firstChapter?.locationHeaderEn ?? ep.titleEn),
          backdrop: place,
          lines: [
            {
              who: lead.id,
              say: isTh ? lead.catchphraseTh : lead.catchphraseEn,
            },
          ],
          after: {
            kind: 'ask',
            prompt: isTh ? lead.catchphraseTh : lead.catchphraseEn,
            options: [
              {
                id: 'opt-reply',
                label: isTh ? 'ตอบกลับอย่างจริงใจ' : 'Reply warmly',
                next: FINISH,
                change: { bond: 1 },
              },
            ],
          },
        },
      ],
      endings: ep.endings.slice(0, 3).map((e) => ({
        id: e.id,
        title: isTh ? e.titleTh : e.titleEn,
        text: isTh ? e.epilogueTh : e.epilogueEn,
        tone: e.secret ? 'secret' : 'good',
        when: {},
      })),
    }),
  )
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
