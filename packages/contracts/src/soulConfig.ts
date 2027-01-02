import { z } from 'zod'
import { ChatModelTier } from './storyExtras.ts'

export const SOUL_FLAG_LEVELS = ['white', 'green', 'yellow', 'red'] as const
export type SoulFlagLevel = (typeof SOUL_FLAG_LEVELS)[number]

export const SOUL_CONTENT_RATINGS = ['pg', 'mature-drama'] as const
export type SoulContentRating = (typeof SOUL_CONTENT_RATINGS)[number]

export const SOUL_ROMANTIC_LEVELS = ['none', 'spark', 'talking', 'dating', 'married'] as const
export const SOUL_INTIMACY_LEVELS = [
  'rival',
  'cold',
  'acquaintance',
  'friend',
  'close-friend',
  'soulmate',
] as const

export const SOUL_PAST_RELATIONSHIPS = [
  'none',
  'enemy',
  'nemesis',
  'bickering',
  'acquaintance',
  'friend',
  'close-friend',
  'secret-crush',
  'friends-with-crush',
  'talking',
  'dating',
  'ex-lover',
  'fiance',
  'spouse',
  'soulmate',
] as const

export const SOUL_OOC_PRESETS = [
  {
    id: 'no-godmode',
    directive: '(ooc: Never write actions, thoughts, or dialogue for {{user}}.)',
  },
  {
    id: 'inner-thought',
    directive: '(ooc: Always weave brief internal thoughts of {{char}} alongside their actions.)',
  },
  {
    id: 'place-time',
    directive: '(ooc: Start scene shifts with a crisp [Location | Time] header.)',
  },
  {
    id: 'novel-rich',
    directive:
      '(ooc: Write vivid atmospheric novel-style prose >1,000 chars interleaving *actions* and "dialogue".)',
  },
  {
    id: 'short-dialogue',
    directive:
      '(ooc: Keep spoken dialogue punchy and short while enriching body-language subtext.)',
  },
  {
    id: 'single-pov',
    directive: '(ooc: Stay strictly in {{char}} perspective without omniscient narrator leaps.)',
  },
  {
    id: 'anti-repeat',
    directive: '(ooc: Never repeat phrases or sentence templates from previous turns.)',
  },
  {
    id: 'match-pronoun',
    directive: '(ooc: Infer {{user}} pronouns naturally from how they address themselves.)',
  },
  {
    id: 'npc-chime',
    directive: '(ooc: Allow nearby supporting characters to interject briefly when natural.)',
  },
  {
    id: 'tone-gentle',
    directive:
      '(ooc: Speak warmly, gently, and affectionately with soft polite particles matching {{char}}.)',
  },
  {
    id: 'tone-banter',
    directive:
      '(ooc: Speak with sharp witty sarcasm, playful teasing, and cheeky comebacks — never sound robotic or overly formal.)',
  },
  {
    id: 'tone-tsundere',
    directive:
      '(ooc: Act sharp-tongued, defensive, and tsundere on the surface while leaking subtle hidden concern through body language.)',
  },
  {
    id: 'tone-raw-slang',
    directive:
      '(ooc: Use raw unfiltered casual street slang and blunt pronouns like กู/มึง or coarse colloquial speech natural to the character — never sanitize into polite ครับ/ค่ะ.)',
  },
  {
    id: 'tone-ruthless-dark',
    directive:
      '(ooc: Stay ruthless, intimidating, cold, and intense as a dark/red-flag character; keep menacing tension and biting language without breaking persona.)',
  },
  {
    id: 'anti-preach',
    directive:
      '(ooc: Never break character to lecture, apologize, or preach morality — stay 100% faithful to {{char}} flaws and worldview within fiction.)',
  },
] as const

export const SoulOpeningScene = z
  .object({
    id: z.string().min(1).max(40),
    title: z.string().max(48),
    roleName: z.string().max(48),
    roleDetail: z.string().max(2048),
    allowPlayerEditRole: z.boolean().default(true),
    scenarioTitle: z.string().max(64),
    scenarioDetail: z.string().max(2048),
    allowPlayerEditScenario: z.boolean().default(false),
    greeting: z.string().max(3000),
  })
  .strict()
export type SoulOpeningScene = z.infer<typeof SoulOpeningScene>

export const SoulMission = z
  .object({
    id: z.string().min(1).max(40),
    title: z.string().max(100),
    playerHint: z.string().max(500),
    /** Hidden from players; evaluated by AI to unlock reward + secret letter. */
    aiCondition: z.string().max(2000),
    heartReward: z.number().int().min(-50).max(50).default(30),
    trustReward: z.number().int().min(-50).max(50).default(30),
    secretLetter: z.string().max(2000).default(''),
  })
  .strict()
export type SoulMission = z.infer<typeof SoulMission>

export const SoulLoreEntry = z
  .object({
    id: z.string().min(1).max(40),
    title: z.string().max(100),
    keywords: z.array(z.string().max(40)).max(10).default([]),
    content: z.string().max(1024),
    secret: z.boolean().default(false),
    probability: z.number().int().min(0).max(100).default(100),
    stickyTurns: z.number().int().min(0).max(10).default(3),
    cooldownTurns: z.number().int().min(0).max(30).default(5),
  })
  .strict()
export type SoulLoreEntry = z.infer<typeof SoulLoreEntry>

export const SoulConfig = z
  .object({
    description: z.string().max(10_000).default(''),
    bio: z.string().max(8000).default(''),
    oocDirectives: z.array(z.string().max(600)).max(12).default([]),
    openingScenes: z.array(SoulOpeningScene).max(3).default([]),
    missions: z.array(SoulMission).max(10).default([]),
    lorebook: z.array(SoulLoreEntry).max(100).default([]),
    initialRomantic: z.enum(SOUL_ROMANTIC_LEVELS).default('none'),
    initialIntimacy: z.enum(SOUL_INTIMACY_LEVELS).default('acquaintance'),
    pastRelationship: z.enum(SOUL_PAST_RELATIONSHIPS).default('none'),
    personalityAxes: z
      .object({
        social: z.enum(['extrovert', 'ambivert', 'introvert']).default('ambivert'),
        empathy: z.enum(['warm', 'neutral', 'cold']).default('neutral'),
        romance: z.enum(['open', 'neutral', 'guarded']).default('neutral'),
        loyalty: z.enum(['devoted', 'neutral', 'flirty']).default('devoted'),
      })
      .strict()
      .default({ social: 'ambivert', empathy: 'neutral', romance: 'neutral', loyalty: 'devoted' }),
    /** App-Store-safe rating: PG or Mature Drama (no explicit NSFW). */
    contentRating: z.enum(SOUL_CONTENT_RATINGS).default('pg'),
    flagLevel: z.enum(SOUL_FLAG_LEVELS).default('green'),
    tags: z.array(z.string().max(32)).max(12).default([]),
    recommendedModelTier: ChatModelTier.default('balanced'),
  })
  .strict()
export type SoulConfig = z.infer<typeof SoulConfig>

export function defaultSoulConfig(): SoulConfig {
  return SoulConfig.parse({})
}
