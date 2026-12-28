import {
  clipName,
  jobOf,
  type OwnPicture,
  ownAsset,
  type PictureKind,
  readThingDefaults,
} from '@ep/contracts'
import manifest from '../../../../packages/assets/manifest.json' with { type: 'json' }
import thingGroups from '../../../../packages/assets/things.json' with { type: 'json' }
import library from '../../../../packages/i18n/messages/en/library.json' with { type: 'json' }
import type { OwnThings } from './making.ts'

const nameOf = (id: string) => {
  const [kind, ...rest] = id.replace(/\.neutral$/, '').split('.')
  if (kind === 'prop') return (library.prop as Record<string, string>)[rest.join('-')]
  const names: Record<string, string> = kind === 'backdrop' ? library.backdrop : library.character
  return names[kind === 'backdrop' ? rest.join('-') : [kind, ...rest].join('-')]
}

const thingDefaults = readThingDefaults(thingGroups)
/** What a new thing is given when nobody says otherwise. */
export const thingJob = (asset: string) => jobOf(thingDefaults(asset))

/** What a thing does without being told, so that nobody has to set it up. */
function describeJob(id: string) {
  const { tool, turnsOn, leads, act, size } = thingDefaults(id)
  const jobs = [
    tool && `tool ${tool.kind}`,
    turnsOn && (turnsOn.lights ? 'lamp' : 'turns on'),
    leads && 'door: say where to',
    act,
  ].filter(Boolean)
  return ` (size ${size}${jobs.length > 0 ? `; ${jobs.join(', ')}` : ''})`
}

const list = (pattern: RegExp, more = (_: string) => '') =>
  Object.keys(manifest)
    .filter((id) => pattern.test(id) && nameOf(id))
    .map((id) => `${id} = ${nameOf(id)}${more(id)}`)
    .join('\n')

const CHARACTERS = list(/^(cast\..+\.neutral|character\..+|avatar\..+)$/)
const PLACES = list(/^backdrop\./)
const THINGS = list(/^prop\./, describeJob)

/** Every picture there is for somebody's stories: the game's, and those they brought. */
export interface PictureShelf {
  has: (id: string) => boolean
  characters: string
  places: string
  things: string
  clips: string
  /** Only what they brought, or an empty text. */
  own: string
}

export function shelfWith({ pictures: own, clips }: OwnThings): PictureShelf {
  const ids = new Set<string>([
    ...own.map(({ id, kind }: OwnPicture) => ownAsset(id, kind)),
    ...clips.map(({ id }) => clipName(id)),
  ])
  const films = clips.map(({ id, name }) => `${clipName(id)} = ${name}`)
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
    things: THINGS,
    clips: films.join('\n'),
    own: [
      ...(characters.length > 0 ? ['As portrait:', ...characters] : []),
      ...(places.length > 0 ? ['As backdrop:', ...places] : []),
      ...(films.length > 0 ? ['As clip, with show_clip:', ...films] : []),
    ].join('\n'),
  }
}
export const GAME_SHELF = shelfWith({ pictures: [], clips: [] })
