import { z } from 'zod'
import { ActorVisual, RoleBrief, StageVisual } from './actorVisual.ts'
import {
  CREATE_TEXT_LIMITS,
  EndingCondition,
  EndingRule,
  RemixPolicy,
  StoryBlockNode,
  StoryCarryOver,
  validateEpisodeReachability,
} from './episode.ts'
import { AssetId, CastMember, Locale, Slug, StageSpec } from './scenario.ts'
import { StoryTheme } from './storyTheme.ts'

const ROOM_SITUATION_MAX = 300

const line = (max: number, min = 1) => z.string().trim().min(min).max(max)

export const StoryBoard = z
  .array(StoryBlockNode)
  .min(1)
  .superRefine((blocks, ctx) => {
    for (const message of validateEpisodeReachability(blocks).errors) {
      ctx.addIssue({ code: 'custom', message })
    }
  })
export const EpisodeV2 = StageSpec.safeExtend({
  storyBoard: StoryBoard,
  status: z.enum(['draft', 'published']),
  shareSlug: Slug,
})
export type EpisodeV2 = z.infer<typeof EpisodeV2>

export const CreatedEpisodeText = z
  .object({
    locale: Locale,
    title: line(CREATE_TEXT_LIMITS.title, 2),
    tagline: line(CREATE_TEXT_LIMITS.tagline, 4),
    situation: line(CREATE_TEXT_LIMITS.situation, 8),
    cast: z.record(
      Slug,
      z
        .object({ name: line(CREATE_TEXT_LIMITS.name), bio: line(CREATE_TEXT_LIMITS.bio, 4) })
        .strict(),
    ),
    blockTitles: z.record(Slug, line(CREATE_TEXT_LIMITS.title)),
  })
  .strict()
export type CreatedEpisodeText = z.infer<typeof CreatedEpisodeText>

export const CustomEpisode = EpisodeV2.safeExtend({
  format: z.enum(['party', 'storytelling']),
  remixPolicy: RemixPolicy.optional(),
  unlisted: z.boolean().default(false),
  secrets: z.array(Slug).optional(),
  hiddenLore: z.string().max(CREATE_TEXT_LIMITS.hiddenLore).optional(),
  text: CreatedEpisodeText.optional(),
  secretEndings: z.array(Slug).optional(),
})
  .strict()
  .refine((e) => !e.text || e.cast.every(({ id }) => e.text?.cast[id]), {
    message: 'every cast member needs a name and bio',
    path: ['text', 'cast'],
  })
  .transform((e) => ({
    ...e,
    remixPolicy: e.remixPolicy ?? (e.format === 'party' ? 'full' : 'template'),
  }))
export type CustomEpisode = z.output<typeof CustomEpisode>

/** One finished game, as the person who hosted it sees it in their history. */
export const HostedMatch = z.object({
  id: z.uuid(),
  stage_id: z.string(),
  winner_name: z.string(),
  winner_score: z.int(),
  created_at: z.iso.datetime(),
})
export type HostedMatch = z.infer<typeof HostedMatch>

const SharedCastMember = CastMember.extend({ visual: ActorVisual.optional() })

/** What anyone holding a share link may read: never the notes, secrets or hidden endings. */
export const SharedEpisode = z.object({
  shareSlug: Slug,
  backdrop: AssetId,
  theme: StoryTheme.optional(),
  stageVisual: StageVisual.optional(),
  roleBriefs: z.array(RoleBrief).max(16).optional(),
  cast: z.array(SharedCastMember).min(1).max(3),
  text: CreatedEpisodeText,
  /** One per round, for a story with more than the single situation in its text. */
  roundSituations: z.array(line(ROOM_SITUATION_MAX, 8)).min(1).max(8).optional(),
})
export type SharedEpisode = z.infer<typeof SharedEpisode>

/** In order: the first is `s1`, the next `s2`. The worker numbers them the same way. */
export const episodeSituations = ({ roundSituations, text }: SharedEpisode): readonly string[] =>
  roundSituations ?? [text.situation]

export const StoryDecision = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('vote'), meters: z.record(z.string(), z.number().finite()) }),
  z.strictObject({
    kind: z.literal('condition'),
    condition: EndingCondition,
    carry: StoryCarryOver,
  }),
  z.strictObject({
    kind: z.literal('ending'),
    rules: z.array(EndingRule).min(1),
    carry: StoryCarryOver,
  }),
])
export type StoryDecision = z.infer<typeof StoryDecision>
