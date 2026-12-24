import { type OwnPicture, ownAsset, type PictureKind } from '@ep/contracts'
import manifest from '../../../../packages/assets/manifest.json' with { type: 'json' }
import library from '../../../../packages/i18n/messages/en/library.json' with { type: 'json' }

const nameOf = (id: string) => {
  const [kind, ...rest] = id.replace(/\.neutral$/, '').split('.')
  const names: Record<string, string> = kind === 'backdrop' ? library.backdrop : library.character
  return names[kind === 'backdrop' ? rest.join('-') : [kind, ...rest].join('-')]
}

const list = (pattern: RegExp) =>
  Object.keys(manifest)
    .filter((id) => pattern.test(id) && nameOf(id))
    .map((id) => `${id} = ${nameOf(id)}`)
    .join('\n')

const CHARACTERS = list(/^(cast\..+\.neutral|character\..+|avatar\..+)$/)
const PLACES = list(/^backdrop\./)

/** Every picture there is for somebody's stories: the game's, and those they brought. */
export interface PictureShelf {
  has: (id: string) => boolean
  characters: string
  places: string
  /** Only what they brought, or an empty text. */
  own: string
}

export function shelfWith(own: readonly OwnPicture[]): PictureShelf {
  const ids = new Set<string>(own.map(({ id, kind }) => ownAsset(id, kind)))
  const listed = (wanted: PictureKind) =>
    own
      .filter(({ kind }) => kind === wanted)
      .map(({ id, kind, name, poses, isDrawn }) => {
        const by = isDrawn ? 'drawn by AI, so far' : 'only drawn'
        const faces = kind === 'character' ? ` (${by} ${poses.join(', ')})` : ''
        return `${ownAsset(id, kind)} = ${name}${faces}`
      })
  const [characters, places] = [listed('character'), listed('place')]
  return {
    has: (id) => Object.hasOwn(manifest, id) || ids.has(id),
    characters: [...characters, CHARACTERS].join('\n'),
    places: [...places, PLACES].join('\n'),
    own: [
      ...(characters.length > 0 ? ['As portrait:', ...characters] : []),
      ...(places.length > 0 ? ['As backdrop:', ...places] : []),
    ].join('\n'),
  }
}
export const GAME_SHELF = shelfWith([])
