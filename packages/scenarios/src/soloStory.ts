import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  BOND_LIMIT,
  type CastPose,
  type CreatedStory,
  compileCreatedStory,
  type Locale,
  type OldLie,
  type OwnEffect,
  type SoloEpisode,
  SoloRules,
  SoloScript,
  StageSoloStory,
  type StoryFollows,
  StoryGraph,
  type StoryNode,
  type StoryRules,
  soloEndingId,
} from '@ep/contracts'
import { z } from 'zod'
import { getCase } from './cases.ts'
import { CATALOG_DIR, getCatalogEpisodeById } from './catalog.ts'
import { findsIn } from './finds.ts'
import { getPlay, type WrittenPlay } from './plays.ts'

export type SoloStory = StoryGraph & {
  words: { must: readonly string[]; banned: readonly string[] }
  acts: number
  /** Set by the creator of a player-made story; the built-in ones share one set. */
  rules?: StoryRules
  /** Written for this story; its lines name them. */
  effects?: readonly OwnEffect[]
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

const STAGES_DIR = fileURLToPath(new URL('../stages', import.meta.url))

type SoloChapter = SoloEpisode['chapters'][number]
export type Bilingual = { th: string; en: string }
export type Swing = SoloRules['swings']['believed']
export type Context = {
  episode: SoloEpisode
  script: SoloScript
  rules: SoloRules
  locale: Locale
  t: (text: Bilingual) => string
  field: <K extends string>(item: Record<`${K}Th` | `${K}En`, string>, key: K) => string
  lead: string
  ally: string
  gossip: string
}

const MIDDLE_OF_METER = 50
const ENDING_TONES = {
  true_save: 'good',
  chaotic_save: 'funny',
  busted: 'bad',
  secret: 'secret',
} as const

let cachedRules: SoloRules | null = null

export function loadSoloRules(): SoloRules {
  cachedRules ??= SoloRules.parse(
    JSON.parse(readFileSync(join(CATALOG_DIR, 'solo-rules.json'), 'utf8')),
  )
  return cachedRules
}

export function loadSoloScripts(seasonId: string): Record<string, SoloScript> {
  const path = join(CATALOG_DIR, 'solo', `${seasonId}.json`)
  if (!existsSync(path)) return {}
  return z.record(z.string(), SoloScript).parse(JSON.parse(readFileSync(path, 'utf8')))
}

const clampBond = (value: number) => Math.max(-BOND_LIMIT, Math.min(BOND_LIMIT, value))

function swingEffect({ lead, gossip }: Context, swing: Swing, flag?: string) {
  return { bond: { [lead]: swing.lead, [gossip]: swing.crowd }, ...(flag && { flag }) }
}

/** Answers are scored against the other answers of the same act, so no act is free points. */
export function answerSwings(chapter: SoloChapter, step: number): Swing[] {
  const average = (key: 'primaryDelta' | 'secondaryDelta') =>
    chapter.choices.reduce((sum, choice) => sum + choice[key], 0) / chapter.choices.length
  const lead = average('primaryDelta')
  const crowd = average('secondaryDelta')
  return chapter.choices.map((choice) => ({
    lead: Math.round((choice.primaryDelta - lead) / step),
    crowd: Math.round((choice.secondaryDelta - crowd) / step),
  }))
}

export function poseFor(swing: Swing): CastPose {
  if (swing.lead < 0) return swing.crowd > 0 ? 'facepalm-done' : 'shocked-rage'
  return swing.lead > 0 ? 'roast-laugh' : 'neutral'
}

function actNodes(context: Context, index: number, after: string): StoryNode[] {
  const { episode, script, rules, t, field, lead } = context
  const chapter = episode.chapters[index] as SoloChapter
  const act = index + 1
  const place = chapter.id
  const swings = answerSwings(chapter, rules.meterStep)
  const reply = (
    id: string,
    who: string | undefined,
    text: Bilingual,
    pose: CastPose,
  ): StoryNode => ({
    id,
    kind: 'scene',
    place,
    act,
    lines: [{ ...(who && { who }), say: t(text), pose }],
    next: after,
  })
  return [
    {
      id: chapter.id,
      kind: 'scene',
      place,
      act,
      lines: [{ say: field(chapter, 'narration') }, { who: lead, say: field(chapter, 'leadLine') }],
      next: act === 4 ? 'help' : `answer-${act}`,
    },
    {
      id: `answer-${act}`,
      kind: 'choice',
      prompt: t(rules.copy.answer),
      act,
      options: chapter.choices.map((choice, i) => ({
        label: field(choice, 'label'),
        tone: choice.tone,
        effect: swingEffect(
          context,
          swings[i] as Swing,
          script.secret.picks.includes(choice.id) ? `said-${choice.id}` : undefined,
        ),
        next: `after-${choice.id}`,
      })),
      say: {
        to: lead,
        believed: { effect: swingEffect(context, rules.swings.believed), next: `believed-${act}` },
        doubted: { effect: swingEffect(context, rules.swings.doubted), next: `doubted-${act}` },
      },
    },
    ...chapter.choices.map((choice, i) => {
      const reaction = script.reactions[choice.id]
      if (!reaction) throw new Error(`${episode.id}: nobody reacts to ${choice.id}`)
      const who = reaction.who === 'narrator' ? undefined : context[reaction.who]
      return reply(`after-${choice.id}`, who, reaction, poseFor(swings[i] as Swing))
    }),
    reply(`believed-${act}`, lead, script.believed[index] as Bilingual, 'roast-laugh'),
    reply(`doubted-${act}`, lead, script.doubted[index] as Bilingual, 'shocked-rage'),
  ]
}

/** How somebody returns a favour. The others may answer in between. */
export const payoffLines = (context: Context, role: 'ally' | 'gossip') =>
  context.script[role].payoff.map((line) => ({
    ...(line.who !== 'narrator' && { who: context[line.who] }),
    say: context.t(line),
    pose: 'neutral' as const,
  }))

function privateTalkNodes(context: Context, role: 'ally' | 'gossip', place: string): StoryNode[] {
  const { episode, script, rules, t, field } = context
  const who = context[role]
  const talk = script[role]
  const name = field(episode.cast[role === 'ally' ? 1 : 2], 'name')
  const offers = [
    { ...talk.right, id: `${role}-agrees`, swing: rules.swings.rightOffer, flag: `${role}-helps` },
    { ...talk.wrong, id: `${role}-refuses`, swing: rules.swings.wrongOffer, flag: undefined },
  ]
  // The useful offer must not always be the first button.
  const shown = (episode.episodeNumber + (role === 'ally' ? 0 : 1)) % 2 ? offers.reverse() : offers
  const scene = (id: string, text: Bilingual, pose: CastPose, next: string): StoryNode => ({
    id,
    kind: 'scene',
    place,
    act: 3,
    lines: [{ who, say: t(text), pose }],
    next,
  })
  return [
    scene(`meet-${role}`, talk.open, 'neutral', `offer-${role}`),
    {
      id: `offer-${role}`,
      kind: 'choice',
      prompt: t(rules.copy.offer).replace('{name}', name),
      act: 3,
      options: shown.map(({ id, label, swing, flag }) => ({
        label: t(label),
        effect: swingEffect(context, swing, flag),
        next: id,
      })),
      say: {
        to: who,
        believed: {
          effect: swingEffect(context, rules.swings.rightOffer, `${role}-helps`),
          next: `${role}-agrees`,
        },
        doubted: {
          effect: swingEffect(context, rules.swings.wrongOffer),
          next: `${role}-refuses`,
        },
      },
    },
    ...offers.map(({ id, reply, flag }) =>
      scene(id, reply, flag ? 'roast-laugh' : 'facepalm-done', 'act-4'),
    ),
    {
      id: `${role}-pays-back`,
      kind: 'scene',
      place: 'act-4',
      act: 4,
      lines: payoffLines(context, role),
      effect: swingEffect(context, rules.swings[`${role}Payoff`]),
      next: 'answer-4',
    },
  ]
}

function crossroadsNodes({ episode, rules, t, field }: Context): StoryNode[] {
  const see = (index: 1 | 2) =>
    t(rules.copy.see).replace('{name}', field(episode.cast[index], 'name'))
  return [
    {
      id: 'who-to-see',
      kind: 'choice',
      prompt: t(rules.copy.whoToSee),
      act: 3,
      options: [
        { label: see(1), next: 'meet-ally' },
        { label: see(2), next: 'meet-gossip' },
        { label: t(rules.copy.alone), next: 'act-4' },
      ],
    },
    {
      id: 'help',
      kind: 'gate',
      routes: [
        { when: { flag: 'ally-helps' }, next: 'ally-pays-back' },
        { when: { flag: 'gossip-helps' }, next: 'gossip-pays-back' },
      ],
      otherwise: 'answer-4',
    },
  ]
}

function endingNodes(context: Context, goals: Swing): StoryNode[] {
  const { episode, script, field, lead, gossip } = context
  const last = episode.chapters[4] as SoloChapter
  const secretFlags = [
    ...script.secret.picks.map((id) => `said-${id}`),
    ...(script.secret.via ? [`${script.secret.via}-helps`] : []),
  ]
  return [
    {
      id: last.id,
      kind: 'scene',
      place: last.id,
      act: 5,
      lines: [{ say: field(last, 'narration') }, { who: lead, say: field(last, 'leadLine') }],
      next: 'verdict',
    },
    {
      id: 'verdict',
      kind: 'gate',
      routes: [
        { when: { allFlags: secretFlags }, next: 'ending-secret' },
        { when: { bond: { who: lead, min: goals.lead } }, next: 'ending-true-save' },
        { when: { bond: { who: gossip, min: goals.crowd } }, next: 'ending-chaotic-save' },
      ],
      otherwise: 'ending-busted',
    },
    ...episode.endings.map(
      (ending): StoryNode => ({
        id: soloEndingId(ending.kind),
        kind: 'ending',
        tone: ENDING_TONES[ending.kind],
        title: field(ending, 'title'),
        text: field(ending, 'epilogue'),
      }),
    ),
  ]
}

export function contextOf(
  episode: SoloEpisode,
  script: SoloScript,
  locale: Locale,
  rules = loadSoloRules(),
): Context {
  const suffix = locale === 'th' ? 'Th' : 'En'
  const [lead, ally, gossip] = episode.cast
  return {
    episode,
    script,
    rules,
    locale,
    t: (text) => text[locale],
    field: (item, key) => (item as Record<string, string>)[`${key}${suffix}`] as string,
    lead: lead.id,
    ally: ally.id,
    gossip: gossip.id,
  }
}

/** Where the two meters start, and how far each has to rise. */
export function meterGoals(episode: SoloEpisode, rules: SoloRules) {
  const toBond = (value: number) =>
    clampBond(Math.round((value - MIDDLE_OF_METER) / rules.meterStep))
  const start = {
    lead: toBond(episode.relationship.startPrimary),
    crowd: toBond(episode.relationship.startSecondary),
  }
  const goals = {
    lead: clampBond(start.lead + rules.goalAboveStart.lead),
    crowd: clampBond(start.crowd + rules.goalAboveStart.crowd),
  }
  return { start, goals }
}

export function compileSoloStory(
  episode: SoloEpisode,
  script: SoloScript,
  locale: Locale,
  rules = loadSoloRules(),
): SoloStory {
  const [lead, , gossip] = episode.cast
  const context = contextOf(episode, script, locale, rules)
  const { field } = context
  const finds = findsIn(episode.id, locale)
  const { start, goals } = meterGoals(episode, rules)
  const meters = {
    [lead.id]: { label: field(episode.relationship, 'primaryLabel'), goal: goals.lead },
    [gossip.id]: { label: field(episode.relationship, 'secondaryLabel'), goal: goals.crowd },
  }
  const graph = StoryGraph.parse({
    id: episode.id,
    title: field(episode, 'title'),
    cast: episode.cast.map((member) => ({
      id: member.id,
      name: field(member, 'name'),
      relation: field(member, 'relationship'),
      want: field(member, 'personality'),
      secret: field(member, 'secretTip'),
      bond: member === lead ? start.lead : member === gossip ? start.crowd : 0,
      portrait: member.assetId,
      ...(meters[member.id] && { meter: meters[member.id] }),
    })),
    places: episode.chapters.map((chapter) => ({
      id: chapter.id,
      name: field(chapter, 'locationHeader'),
      backdrop: chapter.backdropId,
      things: finds
        .filter(({ act }) => episode.chapters[act - 1]?.backdropId === chapter.backdropId)
        .map(({ thing }) => thing),
    })),
    clues: finds.map(({ thing }) => ({ id: thing.id, text: thing.name })),
    start: 'act-1',
    nodes: [
      ...actNodes(context, 0, 'act-2'),
      ...actNodes(context, 1, 'act-3'),
      ...actNodes(context, 2, 'who-to-see'),
      ...crossroadsNodes(context),
      ...privateTalkNodes(context, 'ally', 'act-3'),
      ...privateTalkNodes(context, 'gossip', 'act-3'),
      ...actNodes(context, 3, 'act-5'),
      ...endingNodes(context, goals),
    ],
  })
  const words = locale === 'th' ? episode.words : script.wordsEn
  return { ...graph, words, acts: episode.chapters.length }
}

const compiled = new Map<string, SoloStory>()

export function loadStageSoloStory(stageId: string): StageSoloStory | null {
  const path = join(STAGES_DIR, stageId, 'solo.json')
  if (!existsSync(path)) return null
  return StageSoloStory.parse(JSON.parse(readFileSync(path, 'utf8')))
}

export function findWrittenStory(id: string): StageSoloStory | null {
  const episode = getCatalogEpisodeById(id)
  if (!episode) return loadStageSoloStory(id)
  const script = loadSoloScripts(episode.seasonId)[id]
  return script ? { episode, script } : null
}

/** Nothing when the story does not exist or is not written for one player. */
export function getSoloStory(id: string, locale: Locale): SoloStory | null {
  const key = `${locale}:${id}`
  const known = compiled.get(key)
  if (known !== undefined) return known
  const play = getPlay(id, locale)
  const written = play ? null : findWrittenStory(id)
  const mystery = written ? null : getCase(id, locale)
  const story = written
    ? compileSoloStory(written.episode, written.script, locale)
    : play
      ? { ...createdSoloStory(play.story), leadsTo: nextAfter(id, play, locale) }
      : mystery && createdSoloStory(mystery)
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
  const { words, rules, effects, follows } = story
  const oldLies = story.oldLies
    ?.map((lie) => ({ ...lie, ideas: lie.ideas.filter(Boolean) }))
    .filter(({ ask, ideas }) => ask && ideas.length > 0)
  return {
    ...compileCreatedStory(story),
    words,
    acts: 1,
    rules,
    ...(effects && { effects }),
    ...(oldLies?.length && { oldLies }),
    ...(story.helper && { helper: story.helper }),
    ...(follows && { follows }),
  }
}
