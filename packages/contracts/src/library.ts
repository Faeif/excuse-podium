import { z } from 'zod'
import type { CreatedStory } from './createdStory.ts'
import { cleanSingleLineText } from './player.ts'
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
})
export type OwnPicture = z.infer<typeof OwnPicture>

export const LibraryView = z.strictObject({
  pictures: z.array(OwnPicture),
  used: z.number().int(),
  limit: z.number().int(),
})
export type LibraryView = z.infer<typeof LibraryView>
