import { z } from 'zod'
import { stageSpecs } from '../../content.ts'

/** The page a story is opened from; main stages, catalogue stories and made ones each have one. */
export function storyPath(id: string): string {
  if (z.uuid().safeParse(id).success) return `/s/${id}`
  if (id.startsWith('case-')) return `/cases/${id}`
  return stageSpecs.some((spec) => spec.id === id) ? `/episodes/${id}` : `/stories/${id}`
}
