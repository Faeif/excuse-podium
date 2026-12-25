import { type AssetId, assetIds, hasAsset } from '@ep/assets'
import { CAST_POSES, type CastPose, type OwnPicture, readOwnAsset } from '@ep/contracts'

const isOnce = /^(character|avatar)\./
const isPosed = /^cast\..+\.neutral$/

export const BACKDROPS = assetIds.filter((id) => id.startsWith('backdrop.'))
export const THINGS = assetIds.filter((id) => id.startsWith('prop.'))
export const CHARACTERS = assetIds.filter((id) => isPosed.test(id) || isOnce.test(id))

/** The texts are keyed without dots, which the translations use for nesting. */
export const libraryKey = (id: string) =>
  id
    .replace(/\.neutral$/, '')
    .replace('.', '/')
    .replaceAll('.', '-')
    .replace(/^(character|avatar|cast)\//, 'character.$1-')
    .replace('/', '.')

/** The expressions this character is drawn with. */
export function posesOf(portrait: string, own: readonly OwnPicture[]): readonly CastPose[] {
  const picture = readOwnAsset(portrait)
  if (picture) return own.find(({ id }) => id === picture.id)?.poses ?? []
  return CAST_POSES.filter((pose) => hasAsset(portrait.replace(/\.neutral$/, `.${pose}`)))
}

export const isDrawn = (id: string): id is AssetId => hasAsset(id)
