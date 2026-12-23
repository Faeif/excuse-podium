import { stages } from '../../content.ts'

/** The page a story is opened from: main stages and catalogue stories have different ones. */
export function storyPath(id: string): string {
  return stages.some(({ spec }) => spec.id === id) ? `/episodes/${id}` : `/stories/${id}`
}
