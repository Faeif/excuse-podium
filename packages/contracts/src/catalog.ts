import { z } from 'zod'
import { ActorVisual, STAGE_3D_PRESETS } from './actorVisual.ts'
import { StoryFormat, StoryMood } from './mood.ts'
import { cleanSingleLineText } from './player.ts'
import { SagaCoverTypography, SagaRomanceSubGenre } from './saga.ts'
import { AssetId, Slug } from './scenario.ts'
import { BOX_STYLES } from './storyTheme.ts'

export const CATALOG_SEASONS = [
  's01-anime-isekai',
  's02-romcom-love',
  's03-campus-dorm',
  's04-office-startup',
  's05-detective-court',
  's06-thai-horror-comedy',
  's07-survival-gameshow',
  's08-family-squad',
  's09-thailand-chaos',
  's10-slice-of-absurd',
] as const
export const UNCHAINED_SEASON_ID = 's11-unchained-worlds' as const
export const CatalogSeasonId = z.enum([...CATALOG_SEASONS, UNCHAINED_SEASON_ID])
export type CatalogSeasonId = z.infer<typeof CatalogSeasonId>

export const CatalogSeasonMeta = z
  .object({
    id: CatalogSeasonId,
    order: z.number().int().min(1).max(12),
    titleTh: cleanSingleLineText(1, 60),
    titleEn: cleanSingleLineText(1, 60),
    taglineTh: cleanSingleLineText(1, 120),
    taglineEn: cleanSingleLineText(1, 120),
    accentTone: z.enum(['marquee', 'onair', 'saved', 'logic', 'chaos', 'drama']),
    iconStickerId: AssetId,
  })
  .strict()
export type CatalogSeasonMeta = z.infer<typeof CatalogSeasonMeta>

export const CatalogCastMember = z
  .object({
    id: Slug,
    role: z.enum(['lead', 'ally', 'gossip']),
    nameTh: cleanSingleLineText(1, 48),
    nameEn: cleanSingleLineText(1, 48),
    titleTh: cleanSingleLineText(1, 60),
    titleEn: cleanSingleLineText(1, 60),
    assetId: AssetId,
    visual: ActorVisual.optional(),
    personalityTh: cleanSingleLineText(4, 160),
    personalityEn: cleanSingleLineText(4, 160),
    speechStyleTh: cleanSingleLineText(4, 180),
    speechStyleEn: cleanSingleLineText(4, 180),
    catchphraseTh: cleanSingleLineText(2, 120),
    catchphraseEn: cleanSingleLineText(2, 120),
    relationshipTh: cleanSingleLineText(2, 100),
    relationshipEn: cleanSingleLineText(2, 100),
    secretTipTh: cleanSingleLineText(4, 180),
    secretTipEn: cleanSingleLineText(4, 180),
    isGossipRisk: z.boolean(),
  })
  .strict()
export type CatalogCastMember = z.infer<typeof CatalogCastMember>

export const CatalogChoiceOption = z
  .object({
    id: Slug,
    labelTh: cleanSingleLineText(2, 90),
    labelEn: cleanSingleLineText(2, 90),
    tone: z.enum(['sweet', 'playful', 'risky', 'bold']),
    primaryDelta: z.number().int().min(-35).max(35),
    secondaryDelta: z.number().int().min(-35).max(35),
    nextChapterId: Slug,
  })
  .strict()
export type CatalogChoiceOption = z.infer<typeof CatalogChoiceOption>

export const CatalogChapter = z
  .object({
    id: Slug,
    actNumber: z.number().int().min(1).max(6),
    kind: z.enum(['narrator', 'scene', 'interlude', 'branch', 'ending']),
    backdropId: AssetId,
    locationHeaderTh: cleanSingleLineText(4, 100),
    locationHeaderEn: cleanSingleLineText(4, 100),
    narrationTh: z.string().trim().min(12).max(400),
    narrationEn: z.string().trim().min(12).max(400),
    leadLineTh: z.string().trim().min(6).max(320),
    leadLineEn: z.string().trim().min(6).max(320),
    choices: z.array(CatalogChoiceOption).min(0).max(3),
    nextChapterIds: z.array(Slug).max(3),
  })
  .strict()
export type CatalogChapter = z.infer<typeof CatalogChapter>

export const CatalogEnding = z
  .object({
    id: Slug,
    kind: z.enum(['true_save', 'chaotic_save', 'busted', 'secret']),
    titleTh: cleanSingleLineText(2, 70),
    titleEn: cleanSingleLineText(2, 70),
    epilogueTh: z.string().trim().min(12).max(360),
    epilogueEn: z.string().trim().min(12).max(360),
    badgeTh: cleanSingleLineText(2, 48),
    badgeEn: cleanSingleLineText(2, 48),
    secret: z.boolean(),
    unlockHintTh: cleanSingleLineText(4, 140),
    unlockHintEn: cleanSingleLineText(4, 140),
  })
  .strict()
export type CatalogEnding = z.infer<typeof CatalogEnding>

export const CatalogRelationshipSpec = z
  .object({
    primaryLabelTh: cleanSingleLineText(2, 40),
    primaryLabelEn: cleanSingleLineText(2, 40),
    secondaryLabelTh: cleanSingleLineText(2, 40),
    secondaryLabelEn: cleanSingleLineText(2, 40),
    startPrimary: z.number().int().min(0).max(100),
    startSecondary: z.number().int().min(0).max(100),
    initialStatusTh: cleanSingleLineText(2, 60),
    initialStatusEn: cleanSingleLineText(2, 60),
  })
  .strict()
export type CatalogRelationshipSpec = z.infer<typeof CatalogRelationshipSpec>

const CatalogEpisodeBase = z.object({
  id: Slug,
  episodeNumber: z.number().int().min(1).max(200),
  seasonId: CatalogSeasonId,
  flagship: z.boolean(),
  titleTh: cleanSingleLineText(4, 96),
  titleEn: cleanSingleLineText(4, 96),
  hookTh: cleanSingleLineText(10, 200),
  hookEn: cleanSingleLineText(10, 200),
  tropeInspirationTh: cleanSingleLineText(4, 100),
  tropeInspirationEn: cleanSingleLineText(4, 100),
  difficulty: z.number().int().min(1).max(5),
  mood: StoryMood,
  /** About how long one way through takes a single player. */
  minutes: z.number().int().min(1).max(60),
  playModes: z
    .array(z.enum(['solo', 'party', 'online']))
    .min(1)
    .max(3),
  primaryBackdropId: AssetId,
  secondaryBackdropId: AssetId,
  bgmId: z.string().regex(/^audio\.bgm\.[a-z0-9-]+$/),
  relationship: CatalogRelationshipSpec,
  cast: z.tuple([CatalogCastMember, CatalogCastMember, CatalogCastMember]),
  plotTwistTh: cleanSingleLineText(10, 220),
  plotTwistEn: cleanSingleLineText(10, 220),
  carryOverItemTh: cleanSingleLineText(2, 60),
  carryOverItemEn: cleanSingleLineText(2, 60),
  chapters: z.array(CatalogChapter).min(4).max(6),
  endings: z.array(CatalogEnding).length(4),
  situationsTh: z.array(cleanSingleLineText(8, 220)).min(3).max(7),
  situationsEn: z.array(cleanSingleLineText(8, 220)).min(3).max(7),
  words: z
    .object({
      must: z.array(cleanSingleLineText(1, 32)).min(4).max(8),
      banned: z.array(cleanSingleLineText(1, 32)).min(4).max(8),
    })
    .strict(),
})

/** An ending as the page of a story shows it. */
export const PublicEnding = CatalogEnding.omit({ kind: true, badgeTh: true, badgeEn: true })
export type PublicEnding = z.infer<typeof PublicEnding>

/** A story that goes on from another one, and is closed until that one is finished. */
const CatalogPart = z
  .object({
    number: z.number().int().min(2),
    after: Slug,
    titleTh: z.string(),
    titleEn: z.string(),
  })
  .strict()

const CatalogVisualExtras = {
  visualStyle: z
    .enum([
      'portrait',
      'living-portrait',
      'stickman-2d',
      'pixel-2d',
      'blocky-3d',
      'custom-2d',
      'model-3d',
    ])
    .optional(),
  stagePreset: z.enum(STAGE_3D_PRESETS).optional(),
  actorPreview: ActorVisual.optional(),
  modeLabel: z
    .enum(['solo-micro', 'solo-deep', 'saga', 'coop-2p', 'duel-1v1', 'party', 'social-deduction'])
    .optional(),
  boxStyle: z.enum(BOX_STYLES).optional(),
  format: StoryFormat.optional(),
  tags: z.array(cleanSingleLineText(1, 24)).max(6).optional(),
  hasSaga: z.boolean().optional(),
  eventNodeCount: z.number().int().min(1).max(90).optional(),
  coverTypography: SagaCoverTypography.optional(),
  allowRemix: z.boolean().optional(),
  romanceSubGenre: SagaRomanceSubGenre.optional(),
  /** Optional sparse per-locale metadata (title, hook, trope) for Wave 2/3 Flagship Sagas. */
  localized: z
    .record(
      z.string(),
      z.object({
        title: z.string().max(120).optional(),
        hook: z.string().max(260).optional(),
        trope: z.string().max(140).optional(),
        initialStatus: z.string().max(120).optional(),
        act1Header: z.string().max(140).optional(),
        act1Desc: z.string().max(320).optional(),
        act1LeadLine: z.string().max(240).optional(),
      }),
    )
    .optional(),
}

export const PublicCatalogEpisode = CatalogEpisodeBase.extend({
  cast: z.array(CatalogCastMember).min(1).max(10),
  chapters: z.array(CatalogChapter).min(1).max(12),
  situationsTh: z.array(cleanSingleLineText(4, 240)).min(1).max(10),
  situationsEn: z.array(cleanSingleLineText(4, 240)).min(1).max(10),
  words: z
    .object({
      must: z.array(cleanSingleLineText(1, 32)).max(8),
      banned: z.array(cleanSingleLineText(1, 32)).max(8),
    })
    .strict(),
  part: CatalogPart.optional(),
  endings: z.array(PublicEnding).min(3).max(12),
  ...CatalogVisualExtras,
}).strict()
export type PublicCatalogEpisode = z.infer<typeof PublicCatalogEpisode>

export const CatalogEpisode = CatalogEpisodeBase.extend({
  /** Server-only AI Director rules — stripped before sending to clients. */
  directorSecretNotes: z.array(z.string().trim().min(8).max(260)).min(2).max(6),
}).strict()
export type CatalogEpisode = z.infer<typeof CatalogEpisode>

export const CatalogSummaryItem = z
  .object({
    id: Slug,
    episodeNumber: z.number().int().min(1).max(200),
    seasonId: CatalogSeasonId,
    flagship: z.boolean(),
    titleTh: cleanSingleLineText(4, 96),
    titleEn: cleanSingleLineText(4, 96),
    hookTh: cleanSingleLineText(10, 200),
    hookEn: cleanSingleLineText(10, 200),
    tropeInspirationTh: cleanSingleLineText(4, 100),
    tropeInspirationEn: cleanSingleLineText(4, 100),
    difficulty: z.number().int().min(1).max(5),
    mood: StoryMood,
    minutes: z.number().int().min(1).max(60),
    playModes: z
      .array(z.enum(['solo', 'party', 'online']))
      .min(1)
      .max(3),
    primaryBackdropId: AssetId,
    leadNameTh: cleanSingleLineText(1, 48),
    leadNameEn: cleanSingleLineText(1, 48),
    leadAssetId: AssetId,
    /** Everybody who is in it. */
    castAssetIds: z.array(AssetId),
    /** What the main character says from the poster. */
    leadLineTh: cleanSingleLineText(1, 200),
    leadLineEn: cleanSingleLineText(1, 200),
    endingCount: z.number().int().min(1).max(12),
    chapterCount: z.number().int().min(1).max(12),
    part: CatalogPart.optional(),
    /** True when the player can type or speak an excuse at the very first question. */
    speaksFirst: z.boolean().optional(),
    /** Total interactive turns/exchanges recorded in story_plays for social proof badges. */
    turns: z.number().int().nonnegative().optional(),
    ...CatalogVisualExtras,
  })
  .strict()
export type CatalogSummaryItem = z.infer<typeof CatalogSummaryItem>

export const CatalogListResponse = z
  .object({
    total: z.number().int().nonnegative(),
    seasons: z.array(CatalogSeasonMeta),
    items: z.array(CatalogSummaryItem),
  })
  .strict()
export type CatalogListResponse = z.infer<typeof CatalogListResponse>
