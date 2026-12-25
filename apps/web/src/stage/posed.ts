import { hasAsset } from '@ep/assets'

/** Some characters are drawn once, others have a picture for every expression. */
export function posed(portrait: string, pose: string): string {
  const art = portrait.replace(/\.neutral$/, `.${pose}`)
  return hasAsset(art) ? art : portrait
}
