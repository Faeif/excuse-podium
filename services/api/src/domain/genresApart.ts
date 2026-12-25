/** Keeps the order, but brings the next other genre forward when two of one kind would touch. */
export function genresApart<Story extends { genre: string | null }>(
  stories: readonly Story[],
): Story[] {
  const left = [...stories]
  const apart: Story[] = []
  while (left.length > 0) {
    const before = apart.at(-1)?.genre
    const other = before ? left.findIndex(({ genre }) => genre !== before) : 0
    apart.push(...left.splice(Math.max(0, other), 1))
  }
  return apart
}
