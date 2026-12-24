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

export const isPicture = (id: string) => Object.hasOwn(manifest, id)
export const listCharacters = () => list(/^(cast\..+\.neutral|character\..+|avatar\..+)$/)
export const listPlaces = () => list(/^backdrop\./)
