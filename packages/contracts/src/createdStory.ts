import { z } from 'zod'
import {
  ActorVisual,
  CastTension,
  RoleBrief,
  STRESS_RESPONSES,
  StageVisual,
} from './actorVisual.ts'
import { BOND_LIMIT, MeterFace } from './branchingStory.ts'
import { CatalogSeasonId } from './catalog.ts'
import { INTERACTION_LIMITS, TALK_MODES } from './interaction.ts'
import { ITEM_LIMITS, StoryItem } from './item.ts'
import { StoryFormat, StoryMood } from './mood.ts'
import { OLD_LIE_LIMITS, OldLieShape } from './oldLie.ts'
import { OWN_EFFECT_LIMITS, OwnEffect } from './ownEffect.ts'
import { cleanSingleLineText } from './player.ts'
import { SagaSpec } from './saga.ts'
import { ActorRig, SANDBOX_LIMITS, SandboxWidget } from './sandboxWidget.ts'
import { AssetId, Locale, Slug } from './scenario.ts'
import { SoulConfig } from './soulConfig.ts'
import { AnswerTone, Staging } from './staging.ts'
import { EndingKeepsake, PromptWeek } from './storyExtras.ts'
import { StoryTheme } from './storyTheme.ts'
import { StoryThing, THING_LIMITS } from './thing.ts'
import { CastPose } from './turn.ts'

/** Leads to whichever ending fits, instead of to another scene. */
export const FINISH = 'finish'

export const CREATED_STORY_LIMITS = {
  cast: 24,
  meters: 5,
  scenes: 60,
  endings: 20,
  lines: 32,
  options: 4,
  words: 8,
  stake: 40,
  title: 80,
  tagline: 140,
  synopsis: 3750,
  name: 40,
  sceneName: 64,
  about: 800,
  label: 90,
  say: 320,
  word: 32,
  parts: 12,
  tags: 10,
  tag: 25,
} as const
const LIMITS = CREATED_STORY_LIMITS

// Texts may be empty here so that a half-written story can be saved; publishing checks them.
const text = (max: number) => cleanSingleLineText(0, max)
const Id = Slug.max(40)
const Level = z.number().int().min(-BOND_LIMIT).max(BOND_LIMIT)
const Change = z.record(Id, Level)

const Spoken = z
  .object({ who: Id.optional(), say: text(LIMITS.say), pose: CastPose.optional() })
  .strict()
const Lines = z.array(Spoken.extend({ stage: Staging.optional() })).max(LIMITS.lines)
export const StoryLines = Lines
export type StoryLine = z.infer<typeof Lines>[number]

/** All of it has to be true. */
const StoryCondition = z
  .object({
    meters: z
      .array(z.object({ id: Id, min: Level.optional(), max: Level.optional() }).strict())
      .max(LIMITS.meters)
      .default([]),
    picked: z.array(Id).max(3).default([]),
    /** Things the player has looked at closely or was given. */
    found: z.array(Id).max(3).optional(),
  })
  .strict()
export type StoryCondition = z.infer<typeof StoryCondition>
export const isOpen = (when: StoryCondition | undefined) =>
  !when || when.meters.length + when.picked.length + (when.found?.length ?? 0) === 0

/** `reply` is what somebody answers right away, before the story goes on. */
const Outcome = z.object({ change: Change.optional(), reply: Spoken.optional(), next: Id }).strict()
export type StoryOutcome = z.infer<typeof Outcome>

/** Somebody gives, takes, swaps or sells something while the player stands in front of them. */
export const StoryDeal = z
  .object({
    id: Id,
    who: Id,
    /** What the player has to hand over. */
    wants: Id.optional(),
    /** Taken off a meter, like money or patience. */
    price: z
      .object({
        meter: Id,
        amount: z
          .number()
          .int()
          .min(1)
          .max(2 * BOND_LIMIT),
      })
      .strict()
      .optional(),
    /** What the player gets for it. */
    gives: Id.optional(),
    /** Nobody can tap it: the character has to be talked into it. */
    byTalk: z.literal(true).optional(),
    needs: StoryCondition.optional(),
    change: Change.optional(),
    reply: Spoken.optional(),
    /** Where the story goes then. Without it, they just go on talking. */
    next: Id.optional(),
  })
  .strict()
export type StoryDeal = z.infer<typeof StoryDeal>

/** A place on the map: from there, the player can walk to every other one. */
export const MapPlace = z.object({ scene: Id, needs: StoryCondition.optional() }).strict()
export type MapPlace = z.infer<typeof MapPlace>

const TalkOutcome = Outcome.extend({
  id: Id,
  label: cleanSingleLineText(1, INTERACTION_LIMITS.outcomeLabel),
  when: cleanSingleLineText(1, INTERACTION_LIMITS.outcomeWhen),
  isDefault: z.literal(true).optional(),
}).strict()

const TalkJudge = z
  .object({
    to: Id,
    mode: z.enum(TALK_MODES).optional(),
    goal: cleanSingleLineText(1, INTERACTION_LIMITS.goal).optional(),
    rubric: cleanSingleLineText(1, INTERACTION_LIMITS.rubric).optional(),
    outcomes: z.array(TalkOutcome).min(2).max(INTERACTION_LIMITS.outcomes).optional(),
    believed: Outcome,
    doubted: Outcome,
  })
  .strict()

const After = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('go'), next: Id }).strict(),
  z
    .object({
      kind: z.literal('ask'),
      prompt: text(LIMITS.say),
      timerSec: z.number().int().min(5).max(120).optional(),
      timeoutNext: Id.optional(),
      options: z
        .array(
          Outcome.extend({
            id: Id,
            label: text(LIMITS.label),
            tone: AnswerTone.optional(),
            needs: StoryCondition.optional(),
            watchers: z.array(Id).max(3).optional(),
          }).strict(),
        )
        .max(LIMITS.options),
      /** The player talks to this character in their own words (excuse, interrogate, flirt, negotiate, etc.). */
      say: TalkJudge.optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal('evidence'),
      prompt: text(LIMITS.say),
      targetWho: Id.optional(),
      matches: z
        .array(z.object({ itemId: Id, outcome: Outcome }).strict())
        .min(1)
        .max(INTERACTION_LIMITS.evidenceMatches),
      wrong: Outcome,
    })
    .strict(),
  z
    .object({
      kind: z.literal('input'),
      prompt: text(LIMITS.say),
      placeholder: text(60).optional(),
      hint: text(120).optional(),
      caseSensitive: z.boolean().default(false),
      accepted: z
        .array(cleanSingleLineText(1, INTERACTION_LIMITS.inputAnswer))
        .min(1)
        .max(INTERACTION_LIMITS.acceptedInputs),
      maxTries: z.number().int().min(1).max(5).default(3),
      correct: Outcome,
      wrong: Outcome,
    })
    .strict(),
  z
    .object({
      kind: z.literal('slider'),
      prompt: text(LIMITS.say),
      min: z.number().min(-10_000).max(10_000),
      max: z.number().min(-10_000).max(10_000),
      step: z.number().positive().default(1),
      unit: text(INTERACTION_LIMITS.unit).optional(),
      ranges: z
        .array(z.object({ min: z.number(), max: z.number(), outcome: Outcome }).strict())
        .min(2)
        .max(INTERACTION_LIMITS.sliderRanges),
    })
    .strict(),
  z
    .object({
      kind: z.literal('minigame'),
      prompt: text(LIMITS.say),
      widgetId: Id,
      timerSec: z.number().int().min(5).max(60).default(15),
      outcomes: z
        .object({
          great: Outcome.optional(),
          win: Outcome,
          lose: Outcome,
        })
        .strict(),
    })
    .strict(),
])

export const CreatedScene = z
  .object({
    id: Id,
    name: text(LIMITS.sceneName),
    backdrop: AssetId,
    stageVisual: StageVisual.optional(),
    things: z.array(StoryThing).max(THING_LIMITS.inScene).optional(),
    /** Nothing can be found here before there is some light. */
    dark: z.literal(true).optional(),
    deals: z.array(StoryDeal).max(ITEM_LIMITS.deals).optional(),
    lines: Lines.min(1),
    after: After,
  })
  .strict()
export type CreatedScene = z.infer<typeof CreatedScene>

export const CreatedEnding = z
  .object({
    id: Id,
    title: text(LIMITS.title),
    text: text(LIMITS.say),
    tone: z.enum(['good', 'bad', 'funny', 'secret']),
    backdrop: AssetId.optional(),
    lines: Lines.default([]),
    when: StoryCondition.optional(),
    /** Optional keepsake trophy granted when this ending is unlocked. */
    keepsake: EndingKeepsake.optional(),
  })
  .strict()
export type CreatedEnding = z.infer<typeof CreatedEnding>

const Words = z.array(text(LIMITS.word)).max(LIMITS.words).default([])
export const StoryWords = z.object({ must: Words, banned: Words }).strict()

export const CreatedCastMember = z
  .object({
    id: Id,
    name: text(LIMITS.name),
    portrait: AssetId,
    /** Optional procedural / 3D / enhanced-motion visual style for this character. */
    visual: ActorVisual.optional(),
    /** Whose voice they speak with: a game portrait, a catalog speaker (`speaker.<name>`), or a cloned voice. */
    voice: AssetId.optional(),
    about: text(LIMITS.about),
    secret: text(LIMITS.about).optional(),
    /** Optional deep character profile (backstory, speech cadence, habits, secrets) up to 4,000 chars. */
    fullProfile: z.string().max(4000).optional(),
    /** Up to 3 short spoken examples so AI voice/dialogue matches this character's exact cadence. */
    speechExamples: z.array(cleanSingleLineText(1, 100)).max(3).optional(),
    stressResponse: z.enum(STRESS_RESPONSES).optional(),
    tensions: z.array(CastTension).max(3).optional(),
    /** 2D Outfit × Emotion Sprite Matrix (Frontia-style) keyed by outfitId -> emotion -> assetIds. */
    outfitSprites: z
      .record(Slug.max(32), z.record(Slug.max(32), z.array(z.string().max(140)).max(6)))
      .optional(),
    /** Saved creator prompts per outfit × emotion slot so each of the 8 expressions can be customized and regenerated cleanly. */
    emotionPrompts: z.record(Slug.max(32), z.record(Slug.max(32), z.string().max(280))).optional(),
  })
  .strict()

export const STYLE_PRESET_IDS = [
  'webtoon-sharp',
  'sepia-warm',
  'light-novel',
  'dark-gothic',
  'cinematic-real',
  'procedural-3d',
  'custom-ref',
] as const
export const StylePresetId = z.enum(STYLE_PRESET_IDS)
export type StylePresetId = z.infer<typeof StylePresetId>

export const MATRIX_EMOTION_IDS = [
  'neutral',
  'happy',
  'blush',
  'thinking',
  'sad',
  'angry',
  'shocked',
  'smirk',
] as const
export const MatrixEmotionId = z.enum(MATRIX_EMOTION_IDS)
export type MatrixEmotionId = z.infer<typeof MatrixEmotionId>

export const VisualDna = z
  .object({
    artStyle: cleanSingleLineText(1, 120),
    lighting: cleanSingleLineText(1, 80),
    palette: z
      .array(z.string().regex(/^#[0-9A-Fa-f]{6}$/))
      .max(5)
      .default([]),
    atmosphere: cleanSingleLineText(1, 100),
    characterNotes: cleanSingleLineText(0, 240).optional(),
    suggestedGenre: CatalogSeasonId.optional(),
    sourceSha256: z.string().max(64).optional(),
  })
  .strict()
export type VisualDna = z.infer<typeof VisualDna>

export const StoryStyleBible = z
  .object({
    preset: StylePresetId.default('webtoon-sharp'),
    referenceAssetIds: z.array(z.string().max(140)).max(4).default([]),
    visualDna: VisualDna.optional(),
    /** Maps castId -> master portrait assetId / CAS id used as Reference Anchor. */
    castAnchors: z.record(Id, z.string().max(140)).optional(),
  })
  .strict()
export type StoryStyleBible = z.infer<typeof StoryStyleBible>

export const DISPLAY_VIEW_MODES = ['drama', 'novel', 'chat-rp', 'game-stage'] as const
export const DisplayViewMode = z.enum(DISPLAY_VIEW_MODES)
export type DisplayViewMode = z.infer<typeof DisplayViewMode>

export const HUD_PRESETS = ['clean', 'romance', 'mystery', 'rpg', 'custom'] as const
export const HudPreset = z.enum(HUD_PRESETS)
export type HudPreset = z.infer<typeof HudPreset>

export const StoryPresentation = z
  .object({
    viewMode: DisplayViewMode.default('drama'),
    castLayout: z.enum(['group', 'focus']).default('group'),
    hudPreset: HudPreset.default('romance'),
    showStatusToast: z.boolean().default(true),
    reduceProtagonistSpeech: z.boolean().default(true),
    enableDice: z.boolean().default(false),
    protagonistMode: z.enum(['custom', 'fixed', 'multi-role']).default('custom'),
    storyAiTier: z.enum(['fast', 'balanced', 'deep']).default('balanced'),
    voiceLanguage: Locale.optional(),
    isSoulOnly: z.boolean().optional(),
  })
  .strict()
export type StoryPresentation = z.infer<typeof StoryPresentation>

export const StoryMediaAsset = z
  .object({
    id: Id,
    name: cleanSingleLineText(1, 64),
    bucket: z.enum(['backdrop', 'situation_cg', 'video', 'bgm']),
    assetId: z.string().max(160).optional(),
    bgmAssetId: z.string().max(160).optional(),
    /** Empty or omitted means available across all events; non-empty restricts AI to those event IDs. */
    eventScope: z.array(Id).max(150).optional(),
    aiVisible: z.boolean().default(true),
  })
  .strict()
export type StoryMediaAsset = z.infer<typeof StoryMediaAsset>

export const StoryStatusVar = z
  .object({
    id: Id,
    label: cleanSingleLineText(1, 48),
    kind: z.enum(['number', 'text', 'time']).default('text'),
    initialValue: cleanSingleLineText(0, 120).default(''),
    rules: cleanSingleLineText(0, 750).default(''),
    unit: cleanSingleLineText(0, 20).optional(),
    min: z.number().finite().optional(),
    max: z.number().finite().optional(),
    isPrimary: z.boolean().default(false),
    showInHud: z.boolean().default(true),
  })
  .strict()
export type StoryStatusVar = z.infer<typeof StoryStatusVar>

export const StoryPrologue = z
  .object({
    id: Id,
    title: cleanSingleLineText(1, 64),
    description: cleanSingleLineText(0, 125).optional(),
    script: z.string().max(10_000).default(''),
    choices: z.array(cleanSingleLineText(1, 500)).max(3).default([]),
    quest: cleanSingleLineText(0, 120).default(''),
  })
  .strict()
export type StoryPrologue = z.infer<typeof StoryPrologue>

export const CreatedMeter = z
  .object({ id: Id, label: text(LIMITS.name), start: Level, goal: Level, ...MeterFace })
  .strict()

export const StoryRules = z
  .object({
    /** Who decides whether an excuse works: the character, or only the mission words. */
    judge: z.enum(['ai', 'words']).default('ai'),
    rounds: z.number().int().min(1).max(5).default(3),
    strictness: z.enum(['easy', 'normal', 'strict']).default('normal'),
    /** The player may ask somebody to back them up before they answer. On unless switched off. */
    witness: z.boolean().optional(),
    /** The cast bets on the player in a group chat. On unless switched off. */
    bets: z.boolean().optional(),
    /** What they bet, like "a pack of noodles". */
    stake: text(LIMITS.stake).optional(),
  })
  .strict()
export type StoryRules = z.infer<typeof StoryRules>

export const OldLie = z.object({ id: Id, who: Id, ...OldLieShape }).strict()
export type OldLie = z.infer<typeof OldLie>

/** How a part opens for somebody whose last part ended like that; without `ending`, for everybody else. */
export const StoryOpening = z
  .object({
    ending: Id.optional(),
    /** What that ending is called, for whoever writes this part. */
    title: text(LIMITS.title).optional(),
    lines: Lines,
  })
  .strict()
export type StoryOpening = z.infer<typeof StoryOpening>

/** The part before this one. This one stays closed until the player has finished that. */
export const StoryFollows = z
  .object({
    story: Slug,
    title: text(LIMITS.title),
    /** Which part this one is. */
    part: z.number().int().min(2).max(LIMITS.parts),
    openings: z.array(StoryOpening).max(LIMITS.endings + 1),
  })
  .strict()
export type StoryFollows = z.infer<typeof StoryFollows>

/** What the card and the page of a story show. Whatever is left out comes from its first scene. */
export const StoryCover = z
  .object({ who: Id.optional(), pose: CastPose.optional(), backdrop: AssetId.optional() })
  .strict()
export type StoryCover = z.infer<typeof StoryCover>

/** A story the way its creator sees it: scenes that lead on, and endings tried in order. */
export const CreatedStory = z
  .object({
    locale: Locale,
    title: text(LIMITS.title),
    tagline: text(LIMITS.tagline),
    /** What it is about, for somebody who is deciding whether to play. */
    synopsis: text(LIMITS.synopsis).optional(),
    mood: StoryMood.optional(),
    /** High-level experience format (anime-vn, webtoon, chat-rp, viral-shorts, rpg-battle, learning-lab, etc.). */
    format: StoryFormat.optional(),
    /** Free-form discovery tags for filtering and personalization (up to 6). */
    tags: z.array(cleanSingleLineText(1, LIMITS.tag)).max(LIMITS.tags).optional(),
    /** Optional UI skin (dialogue box style, typography, HUD style, palette). */
    theme: StoryTheme.optional(),
    /** Optional private role cards per seat for 2P Co-op / 1v1 Duel / Social Deduction rooms. */
    roleBriefs: z.array(RoleBrief).max(16).optional(),
    cover: StoryCover.optional(),
    cast: z.array(CreatedCastMember).min(1).max(LIMITS.cast),
    meters: z.array(CreatedMeter).max(LIMITS.meters),
    scenes: z.array(CreatedScene).min(1).max(LIMITS.scenes),
    /** What characters hand over and what is hidden in things. */
    items: z.array(StoryItem).max(ITEM_LIMITS.inStory).optional(),
    /** One of these is asked before the story begins; the answer stands wherever a line says {lie}. */
    oldLies: z.array(OldLie).max(OLD_LIE_LIMITS.inStory).optional(),
    /** Scenes to walk between freely. A scene that is not on it holds the player until they answer. */
    map: z.array(MapPlace).max(ITEM_LIMITS.map).optional(),
    /** Whom a stuck player can call for a hint. */
    helper: Id.optional(),
    endings: z.array(CreatedEnding).min(1).max(LIMITS.endings),
    /** Effects made for this story; its lines name them. */
    effects: z.array(OwnEffect).max(OWN_EFFECT_LIMITS.effects).optional(),
    /** Custom Canvas 2D / Math character rigs referenced by `visual.kind === 'custom-2d'`. */
    rigs: z.array(ActorRig).max(SANDBOX_LIMITS.rigs).optional(),
    /** Custom interactive Canvas 2D minigames & devices executed in `sandbox-box.html`. */
    widgets: z.array(SandboxWidget).max(SANDBOX_LIMITS.widgets).optional(),
    words: StoryWords.prefault({}),
    rules: StoryRules.prefault({}),
    /** Others may start their own story from this one, and then see all of it, secrets included. */
    remix: z.boolean().default(false),
    follows: StoryFollows.optional(),
    /** Where it stands on the public page, next to the stories of the game. */
    genre: CatalogSeasonId.optional(),
    /** Only for players who said they are 18 or older. */
    adult: z.literal(true).optional(),
    /** Optional ISO week tag when written for the weekly prompt. */
    promptWeek: PromptWeek.optional(),
    /** Optional interactive Saga spec (World Bible + Event-Graph DAG + Cast Voices + Lorebook + Action CGs). */
    saga: SagaSpec.optional(),
    /** Optional Style Bible & Reference Anchor lock for consistent UGC art generation. */
    styleBible: StoryStyleBible.optional(),
    /** Optional Frontia-grade presentation, HUD preset, AI tier, and storytelling rules. */
    presentation: StoryPresentation.optional(),
    /** Optional Khui-AI-grade Soul Creator configuration (OOC directives, 1-3 opening scenes, missions + secret letters, RPG lorebook, 4-color flags). */
    soulConfig: SoulConfig.optional(),
    /** Optional Story-scoped media assets (up to 300 stored; at most 150 marked aiVisible for AI context). */
    mediaAssets: z
      .array(StoryMediaAsset)
      .max(300)
      .refine(
        (items) => items.filter((m) => m.aiVisible !== false).length <= 150,
        'At most 150 mediaAssets may be marked aiVisible for AI context',
      )
      .optional(),
    /** Optional dynamic numeric/text/time status variables (Location, Target, Time, Bond). */
    statusVars: z.array(StoryStatusVar).max(12).optional(),
    /** Optional multi-opening prologues (1–5) using human-readable Stage Script DSL. */
    prologues: z.array(StoryPrologue).max(5).optional(),
    /** Optional additional preview covers for Story Detail carousel (up to 10). */
    galleryCovers: z.array(z.string().max(160)).max(10).optional(),
    /** Optional per-event world rule overrides (inherited downstream). */
    eventPromptOverrides: z.record(Id, z.string().max(7500)).optional(),
    /** Optional 2D free-drag Studio Canvas node coordinates keyed by asset/node id (max 500). */
    canvasLayout: z
      .record(
        z.string().min(1).max(80),
        z.object({ x: z.number().finite(), y: z.number().finite() }).strict(),
      )
      .refine((v) => Object.keys(v).length <= 500, 'canvasLayout may contain at most 500 entries')
      .optional(),
    /** The story this one was started from. */
    basedOn: z
      .object({ slug: Slug, title: z.string().max(LIMITS.title) })
      .strict()
      .optional(),
  })
  .strict()
export type CreatedStory = z.infer<typeof CreatedStory>

export const coverOf = ({
  cover,
  cast,
  scenes,
}: Pick<CreatedStory, 'cover' | 'cast' | 'scenes'>) => {
  const lead = cast.find(({ id }) => id === cover?.who) ?? cast[0]
  return {
    backdrop: cover?.backdrop ?? (scenes[0]?.backdrop as string),
    portrait: lead?.portrait as string,
    pose: cover?.pose ?? ('neutral' as const),
  }
}

/** How this part opens, or nothing when it is a story of its own. */
export const openingsOf = ({ follows }: Pick<CreatedStory, 'follows'>) => follows?.openings ?? []

/** The same change for the lines of every opening. */
export const withOpeningLines = (
  { follows }: Pick<CreatedStory, 'follows'>,
  change: (lines: StoryLine[]) => StoryLine[],
) =>
  follows && {
    follows: {
      ...follows,
      openings: follows.openings.map((opening) => ({ ...opening, lines: change(opening.lines) })),
    },
  }

export const thingsIn = ({ scenes }: Pick<CreatedStory, 'scenes'>) =>
  scenes.flatMap(({ things = [] }) => things)

/** Things stay where they are: coming back to the same picture finds them again, unless the scene has its own list. */
export const thingsHere = (
  { scenes }: Pick<CreatedStory, 'scenes'>,
  { backdrop, things }: Pick<CreatedScene, 'backdrop' | 'things'>,
) => things ?? scenes.find((other) => other.backdrop === backdrop && other.things)?.things

export const optionsOf = ({ after }: Pick<CreatedScene, 'after'>) =>
  after.kind === 'ask' ? after.options : []

/** Every StoryOutcome reachable from a scene's `after` clause, across all 6 interaction modes. */
export function outcomesOfAfter(
  after: CreatedScene['after'],
): (StoryOutcome & { needs?: StoryCondition | undefined })[] {
  switch (after.kind) {
    case 'go':
      return [after]
    case 'ask':
      return [
        ...after.options,
        ...(after.say
          ? [after.say.believed, after.say.doubted, ...(after.say.outcomes ?? [])]
          : []),
        ...(after.timeoutNext ? [{ next: after.timeoutNext }] : []),
      ]
    case 'evidence':
      return [...after.matches.map(({ outcome }) => outcome), after.wrong]
    case 'input':
      return [after.correct, after.wrong]
    case 'slider':
      return after.ranges.map(({ outcome }) => outcome)
    case 'minigame':
      return [
        ...(after.outcomes.great ? [after.outcomes.great] : []),
        after.outcomes.win,
        after.outcomes.lose,
      ]
  }
}

export function firstNextOfAfter(after: CreatedScene['after']): string {
  return outcomesOfAfter(after)[0]?.next ?? FINISH
}
