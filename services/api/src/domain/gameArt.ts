import { readFile } from 'node:fs/promises'
import manifest from '../../../../packages/assets/manifest.json' with { type: 'json' }
import { AppError } from '../lib/errors.ts'

const FOR_STORIES = /^(backdrop|character|avatar|prop)\.|^cast\..+\.neutral$/

/** A place or character of the game, the way the web app shows it. */
export async function gameArt(asset: string, width: number) {
  const entry =
    FOR_STORIES.test(asset) && Object.hasOwn(manifest, asset)
      ? (manifest as Record<string, { src: Record<string, string> }>)[asset]
      : undefined
  const path = entry?.src[width] ?? Object.values(entry?.src ?? {}).at(-1)
  if (!path) throw new AppError(400, 'BAD_REQUEST')
  return readFile(new URL(`../../../../packages/assets/public/${path}`, import.meta.url))
}
