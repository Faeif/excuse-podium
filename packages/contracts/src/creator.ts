import { z } from 'zod'
import { cleanSingleLineText } from './player.ts'
import { AssetId, Slug } from './scenario.ts'
import { HandleSchema } from './social.ts'
import { CreatorFrame, ListedStory } from './storyListing.ts'

export const CREATOR_LIMITS = { name: 24, greeting: 120, about: 160 } as const

const SafeExternalUrl = z
  .string()
  .trim()
  .url()
  .max(200)
  .refine((u) => /^https?:\/\//i.test(u), { message: 'must be http(s) URL' })

export const CreatorLinks = z
  .object({
    x: SafeExternalUrl.optional(),
    youtube: SafeExternalUrl.optional(),
    tiktok: SafeExternalUrl.optional(),
    discord: SafeExternalUrl.optional(),
    donate: SafeExternalUrl.optional(),
    website: SafeExternalUrl.optional(),
  })
  .strict()
export type CreatorLinks = z.infer<typeof CreatorLinks>

export const CreatorHomeLayout = z
  .object({
    showLetters: z.boolean().default(true),
    showPosts: z.boolean().default(true),
    showPopular: z.boolean().default(true),
    showPinned: z.boolean().default(true),
  })
  .strict()
export type CreatorHomeLayout = z.infer<typeof CreatorHomeLayout>

const ImageAssetId = z.string().regex(/^cas\.(avatar|banner)\.[a-f0-9]{32}$/)

/** What somebody chooses to be known by. Never filled in from their account. */
export const CreatorProfile = z
  .object({
    name: cleanSingleLineText(2, CREATOR_LIMITS.name),
    /** Optional unique @handle (case-insensitive, 3-24 lowercase alphanumeric + underscore). */
    handle: HandleSchema.nullable().optional(),
    /** A character of the game: nobody's own photo ends up here unless uploaded via avatarAssetId. */
    face: z.string().regex(/^(?:avatar|cast|character)(?:\.[a-z0-9-]+)+$/),
    avatarAssetId: ImageAssetId.nullable().optional(),
    bannerAssetId: ImageAssetId.nullable().optional(),
    greeting: cleanSingleLineText(2, CREATOR_LIMITS.greeting),
    about: cleanSingleLineText(0, CREATOR_LIMITS.about).default(''),
    /** The place behind them on their page. Without one it is that of their first story. */
    home: AssetId.regex(/^backdrop\./)
      .nullable()
      .default(null),
    frame: CreatorFrame.default('marquee'),
    /** The story shown first. */
    pinned: z.uuid().nullable().default(null),
    links: CreatorLinks.optional(),
    showLikes: z.boolean().optional(),
    handleIsAuto: z.boolean().optional(),
    homeLayout: CreatorHomeLayout.optional(),
  })
  .strict()
export type CreatorProfile = z.infer<typeof CreatorProfile>

const { name: CreatorName, face: CreatorFace, greeting: CreatorGreeting } = CreatorProfile.shape

/** A name the game's own team writes under. Wherever it stands, it says so. */
export const PenName = z
  .object({
    id: z.uuid(),
    nameTh: CreatorName,
    nameEn: CreatorName,
    face: CreatorFace,
    /** The place behind them on their page. */
    home: AssetId,
    greetingTh: CreatorGreeting,
    greetingEn: CreatorGreeting,
    aboutTh: CreatorGreeting,
    aboutEn: CreatorGreeting,
    /** Stories of the catalogue and stages for a group. */
    stories: z.array(Slug).min(1),
  })
  .strict()
export type PenName = z.infer<typeof PenName>

export const OwnCreator = CreatorProfile.extend({ id: z.uuid() }).strict().nullable()
export type OwnCreator = z.infer<typeof OwnCreator>

const Total = z.number().int().nonnegative()
/** What a present costs, where presents can be given. */
const Price = z.number().int().positive().nullable()

export const CreatorPage = CreatorProfile.extend({
  id: z.uuid(),
  followers: Total,
  following: Total.optional(),
  plays: Total,
  hearts: Total,
  isFollowing: z.boolean(),
  isMine: z.boolean(),
  gift: Price,
  stories: z.array(ListedStory),
}).strict()
export type CreatorPage = z.infer<typeof CreatorPage>

export const CreatorRanking = z.array(
  CreatorProfile.pick({ name: true, face: true, frame: true })
    .extend({ id: z.uuid(), stories: Total, followers: Total })
    .strict(),
)
export type CreatorRanking = z.infer<typeof CreatorRanking>

/** What people think of one story, and where the one who asks stands. */
export const StoryStanding = z
  .object({
    creator: CreatorProfile.pick({ name: true, face: true, frame: true, greeting: true })
      .extend({ id: z.uuid(), followers: Total })
      .strict()
      .nullable(),
    hearts: Total,
    isHearted: z.boolean(),
    isFollowing: z.boolean(),
    isMine: z.boolean(),
    gift: Price,
  })
  .strict()
export type StoryStanding = z.infer<typeof StoryStanding>

/** The pen names somebody follows. */
export const FollowedPenNames = z.array(z.uuid())

export const GiftResult = z.object({ paidBalance: Total }).strict()
export type GiftResult = z.infer<typeof GiftResult>

export const PopularStories = z.array(z.object({ id: z.string(), plays: Total }).strict())
export type PopularStories = z.infer<typeof PopularStories>
