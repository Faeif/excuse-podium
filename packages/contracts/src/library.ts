import { z } from 'zod'
import type { CreatedStory } from './createdStory.ts'
import { ApiErrorCode } from './errors.ts'
import { KeptEffect } from './ownEffect.ts'
import { cleanSingleLineText } from './player.ts'
import { STAGING_LIMITS } from './staging.ts'
import { CAST_POSES, CastPose } from './turn.ts'

export const PictureKind = z.enum(['character', 'place'])
export type PictureKind = z.infer<typeof PictureKind>

/** How wide each kind is kept. The names of their files end in one of these. */
export const PICTURE_WIDTHS = { character: [512, 1024], place: [512, 1024, 1536] } as const

const OWN = new RegExp(`^own\\.([0-9a-f]{32})(?:\\.(${CAST_POSES.join('|')}))?$`)

/** The asset name a story uses for somebody's own picture. Only characters have expressions. */
export const ownAsset = (id: string, kind: PictureKind): `own.${string}` =>
  `own.${id.replaceAll('-', '')}${kind === 'character' ? '.neutral' : ''}`

/** Which own picture an asset name means, or nothing for one of the game's. */
export function readOwnAsset(asset: string) {
  const [, hex, pose] = OWN.exec(asset) ?? []
  if (!hex) return null
  const id = hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')
  return {
    id,
    kind: pose ? ('character' as const) : ('place' as const),
    pose: (pose ?? 'neutral') as CastPose,
  }
}

const assetsIn = ({ cast, scenes, endings }: CreatedStory) => [
  ...cast.map(({ portrait }) => portrait),
  ...[...scenes, ...endings].flatMap(({ backdrop }) => backdrop ?? []),
]

/** Every own picture a story shows. */
export const ownPicturesIn = (story: CreatedStory): string[] => [
  ...new Set(assetsIn(story).flatMap((asset) => readOwnAsset(asset)?.id ?? [])),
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
})
export type OwnPicture = z.infer<typeof OwnPicture>

export const StyleChoice = z.strictObject({ isStyle: z.boolean() })

/** Asks the AI for a new picture, or for another expression of one it drew. */
export const DrawOrder = z.discriminatedUnion('what', [
  z.strictObject({
    what: z.literal('new'),
    kind: PictureKind,
    name: cleanSingleLineText(1, 40),
    wish: cleanSingleLineText(3, 400),
    model: z.string(),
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
  }),
)
export type DrawModels = z.infer<typeof DrawModels>

/** Comes at the end of an answer that is already under way, so it says itself how it went. */
export const DrawResult = z.union([
  z.strictObject({ id: z.uuid() }),
  z.strictObject({ error: ApiErrorCode }),
])
export type DrawResult = z.infer<typeof DrawResult>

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
  /** How many pictures; every expression is one. */
  used: z.number().int(),
  limit: z.number().int(),
  /** How many of them may show the AI how to draw. None without the plan for it. */
  styles: z.number().int(),
})
export type LibraryView = z.infer<typeof LibraryView>
