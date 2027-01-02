import { z } from 'zod'
import { type CreatedStory, openingsOf, thingsIn } from './createdStory.ts'
import { ApiErrorCode } from './errors.ts'
import { KeptEffect } from './ownEffect.ts'
import { picturesOnPhone } from './phone.ts'
import { cleanSingleLineText } from './player.ts'
import { ClipName, STAGING_LIMITS } from './staging.ts'
import { CAST_POSES, CastPose } from './turn.ts'

export const PictureKind = z.enum(['character', 'place'])
export type PictureKind = z.infer<typeof PictureKind>

/** How wide each kind is kept. The names of their files end in one of these. */
export const PICTURE_WIDTHS = { character: [512, 1024], place: [512, 1024, 1536] } as const

const withDashes = (hex: string) =>
  hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')

const OWN = new RegExp(`^own\\.([0-9a-f]{32})(?:\\.(${CAST_POSES.join('|')}))?$`)
const OWN_LEGACY = new RegExp(
  `^own\\.(place|character)\\.([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{32})(?:\\.(${CAST_POSES.join('|')}))?$`,
)

/** The asset name a story uses for somebody's own picture. Only characters have expressions. */
export const ownAsset = (id: string, kind: PictureKind): `own.${string}` =>
  `own.${id.replaceAll('-', '')}${kind === 'character' ? '.neutral' : ''}`

/** Which own picture an asset name means, or nothing for one of the game's. */
export function readOwnAsset(asset: string) {
  const [, hex, pose] = OWN.exec(asset) ?? []
  if (hex) {
    return {
      id: withDashes(hex),
      kind: pose ? ('character' as const) : ('place' as const),
      pose: (pose ?? 'neutral') as CastPose,
    }
  }
  const [, legacyKind, rawId, legacyPose] = OWN_LEGACY.exec(asset) ?? []
  if (!legacyKind || !rawId) return null
  const cleanHex = rawId.replaceAll('-', '')
  return {
    id: withDashes(cleanHex),
    kind: legacyKind as PictureKind,
    pose: (legacyPose ?? 'neutral') as CastPose,
  }
}

const spokenParts = (story: CreatedStory) => [
  ...story.scenes,
  ...story.endings,
  ...openingsOf(story),
]

const assetsIn = (story: CreatedStory) => {
  const { cast, cover, scenes, endings } = story
  return [
    ...(cover?.backdrop ? [cover.backdrop] : []),
    ...cast.map(({ portrait }) => portrait),
    ...[...scenes, ...endings].flatMap(({ backdrop }) => backdrop ?? []),
    ...thingsIn({ scenes }).flatMap(({ asset, phone }) => [
      asset,
      ...(phone ? picturesOnPhone(phone) : []),
    ]),
    ...spokenParts(story).flatMap(({ lines }) => lines.flatMap(({ stage }) => stage?.show ?? [])),
  ]
}

/** Every own picture a story shows. */
export const ownPicturesIn = (story: CreatedStory): string[] => [
  ...new Set(assetsIn(story).flatMap((asset) => readOwnAsset(asset)?.id ?? [])),
]

export const clipName = (id: string) => `clip.${id.replaceAll('-', '')}`
/** Which clip a name means, or nothing when it is not the name of one. */
export const readClipName = (name: string) =>
  ClipName.safeParse(name).success ? withDashes(name.slice('clip.'.length)) : null

/** The name a story uses for a voice its creator cloned. */
export const voiceName = (id: string) => `voice.${id.replaceAll('-', '')}`
const OWN_VOICE = /^voice\.([0-9a-f]{32})$/
/** Which cloned voice a name means, or nothing when it names a character of the game. */
export function readVoiceName(name = '') {
  const [, hex] = OWN_VOICE.exec(name) ?? []
  return hex ? withDashes(hex) : null
}

export const VOICE_ACCENTS = [
  'american',
  'british',
  'australian',
  'southeast_asian',
  'japanese',
  'korean',
  'chinese',
  'french',
  'italian',
  'german',
  'spanish',
  'latin_american',
  'brazilian',
  'portuguese',
  'slavic',
  'arabic',
  'african',
] as const
export const VoiceAccent = z.enum(VOICE_ACCENTS)
export type VoiceAccent = z.infer<typeof VoiceAccent>
export const NATIVE_EN_ACCENTS: ReadonlySet<VoiceAccent> = new Set([
  'american',
  'british',
  'australian',
])
export const VoiceAge = z.enum(['young', 'middle_aged', 'old'])
export type VoiceAge = z.infer<typeof VoiceAge>
export const SpeakerVoice = z
  .object({
    id: z.string().regex(/^[A-Z][a-z]+$/),
    accent: VoiceAccent,
    gender: z.enum(['male', 'female']),
    age: VoiceAge,
  })
  .strict()
export type SpeakerVoice = z.infer<typeof SpeakerVoice>

/** Voice IDs excluded from the game catalog and picker (single source of truth). */
export const EXCLUDED_VOICE_IDS: ReadonlySet<string> = new Set([
  'Aarav',
  'Aman',
  'Arjun',
  'Ashok',
  'Bhavana',
  'Deepa',
  'Dev',
  'Divya',
  'Gurpreet',
  'Ishita',
  'Kabir',
  'Karan',
  'Karthik',
  'Kavya',
  'Lekha',
  'Madhura',
  'Manav',
  'Meena',
  'Mohan',
  'Nikhil',
  'Nisha',
  'Priya',
  'Rajan',
  'Rohan',
  'Shalini',
  'Sneha',
  'Sundar',
  'Surya',
  'Vani',
  'Venkat',
])

/** The name a story uses for a direct speaker from the country/accent voice catalog. */
export const speakerVoiceName = (id: string) => `speaker.${id.toLowerCase()}`
const SPEAKER_VOICE = /^speaker\.([a-z]{2,24})$/
/** Which catalog speaker a name means (capitalized voice ID), or null. */
export function readSpeakerVoiceName(name = ''): string | null {
  const [, slug] = SPEAKER_VOICE.exec(name) ?? []
  return slug ? slug.charAt(0).toUpperCase() + slug.slice(1) : null
}

/** Every cloned voice a story speaks with. */
export const voicesIn = (cast: readonly { voice?: string | undefined }[]): string[] => [
  ...new Set(cast.flatMap(({ voice }) => readVoiceName(voice) ?? [])),
]

/** Every clip a story plays. */
export const clipsIn = (story: CreatedStory): string[] => [
  ...new Set(
    spokenParts(story)
      .flatMap(({ lines }) => lines)
      .flatMap(({ stage }) => (stage?.clip && readClipName(stage.clip)) || []),
  ),
]

export const NewPicture = z.strictObject({
  kind: PictureKind,
  name: cleanSingleLineText(1, 40),
  /** Who drew it, to be named where the story is shown. */
  artist: cleanSingleLineText(0, 60),
  /** They said it is their own work, or that they may use it. */
  mine: z.literal(true),
})
export type NewPicture = z.infer<typeof NewPicture>

/** What the AI was given to draw from. */
export const PictureRecipe = z.strictObject({
  wish: z.string(),
  model: z.string(),
  /** Pictures of the game or of its owner, by the names stories use for them. */
  refs: z.array(z.string()),
})
export type PictureRecipe = z.infer<typeof PictureRecipe>

export const OwnPicture = z.strictObject({
  id: z.uuid(),
  kind: PictureKind,
  name: z.string(),
  artist: z.string(),
  /** The expressions it is drawn with. A place only has the first. */
  poses: z.array(CastPose),
  /** Drawn here by AI, which may then also draw more expressions. */
  isDrawn: z.boolean(),
  /** Its owner lets the AI see it, as the way everything is to be drawn. */
  isStyle: z.boolean(),
  /** Nothing for what was brought along, or drawn before this was kept. */
  recipe: PictureRecipe.nullable(),
})
export type OwnPicture = z.infer<typeof OwnPicture>

export const StyleChoice = z.strictObject({ isStyle: z.boolean() })

/** As many pictures as one drawing can go by. */
export const REFERENCE_LIMIT = 4

/** Asks the AI for a new picture, or for another expression of one it drew. */
export const DrawOrder = z.discriminatedUnion('what', [
  z.strictObject({
    what: z.literal('new'),
    kind: PictureKind,
    name: cleanSingleLineText(1, 40),
    wish: cleanSingleLineText(3, 400),
    model: z.string(),
    /** Naming their own picture here is how somebody lets the AI see it, this once. */
    refs: z.array(z.string().max(120)).max(REFERENCE_LIMIT).default([]),
  }),
  z.strictObject({
    what: z.literal('pose'),
    of: z.uuid(),
    pose: CastPose.exclude(['neutral']),
    model: z.string(),
  }),
])
export type DrawOrder = z.infer<typeof DrawOrder>

/** The models to choose from, cheapest first, with what a picture costs. */
export const DrawModels = z.array(
  z.strictObject({
    id: z.string(),
    name: z.string(),
    coins: z.record(PictureKind, z.number().int()),
    /** Every picture to start from after the first adds this. */
    coinsPerReference: z.number().int(),
  }),
)
export type DrawModels = z.infer<typeof DrawModels>

export const drawCoins = (
  { coins, coinsPerReference }: Pick<DrawModels[number], 'coins' | 'coinsPerReference'>,
  kind: PictureKind,
  refs = 0,
) => coins[kind] + coinsPerReference * Math.max(0, refs - 1)

/** Comes at the end of an answer that is already under way, so it says itself how it went. */
export const DrawResult = z.union([
  z.strictObject({ id: z.uuid() }),
  z.strictObject({ error: ApiErrorCode }),
])
export type DrawResult = z.infer<typeof DrawResult>

/** Asks the AI to film a few seconds that begin with a picture of a place. */
export const ClipOrder = z.strictObject({
  place: z.string().max(120),
  name: cleanSingleLineText(1, 40),
  wish: cleanSingleLineText(3, 400),
  model: z.string(),
})
export type ClipOrder = z.infer<typeof ClipOrder>

/** The models that film, cheapest first, with what a clip costs. */
export const ClipModels = z.array(
  z.strictObject({
    id: z.string(),
    name: z.string(),
    coins: z.number().int(),
    seconds: z.number(),
    hasSound: z.boolean(),
  }),
)
export type ClipModels = z.infer<typeof ClipModels>

export const OwnClip = z.strictObject({ id: z.uuid(), name: z.string() })
export type OwnClip = z.infer<typeof OwnClip>

/** One moment of a saved move, counted from where a character stands, so it fits everybody. */
export const MoveStep = z.strictObject({
  at: z.number().min(0).max(1),
  x: z.number().min(-300).max(300),
  y: z.number().min(-300).max(300),
  /** Percent of the size they stand at. */
  size: z.number().min(1).max(1500),
  tilt: z.number().min(-720).max(720),
  pose: CastPose.optional(),
})
export type MoveStep = z.infer<typeof MoveStep>

export const NewMove = z.strictObject({
  name: cleanSingleLineText(1, 40),
  steps: z.array(MoveStep).min(1).max(STAGING_LIMITS.keys),
  jerky: z.boolean(),
})
export type NewMove = z.infer<typeof NewMove>

export const OwnMove = NewMove.extend({ id: z.uuid() })
export type OwnMove = z.infer<typeof OwnMove>

export const LibraryView = z.strictObject({
  pictures: z.array(OwnPicture),
  moves: z.array(OwnMove),
  effects: z.array(KeptEffect),
  clips: z.array(OwnClip),
  /** How many pictures; every expression is one, and so is a clip. */
  used: z.number().int(),
  limit: z.number().int(),
  /** How many of them may show the AI how to draw. None without the plan for it. */
  styles: z.number().int(),
})
export type LibraryView = z.infer<typeof LibraryView>
