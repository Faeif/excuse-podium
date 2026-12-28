import type { CatalogSummaryItem } from '@ep/contracts'

export interface PartRow {
  id: string
  number: number
  titleTh: string
  titleEn: string
}

type Item = Pick<CatalogSummaryItem, 'id' | 'titleTh' | 'titleEn' | 'part'>

const rowOf = ({ id, titleTh, titleEn, part }: Item): PartRow => ({
  id,
  titleTh,
  titleEn,
  number: part?.number ?? 1,
})

/** The main stages are not in the catalogue, so only the part after them knows their title. */
const rowBefore = ({ after, number, titleTh, titleEn }: NonNullable<Item['part']>): PartRow => ({
  id: after,
  titleTh,
  titleEn,
  number: number - 1,
})

/** Every part of the story this one belongs to, the first one first. Nothing when it stands alone. */
export function partsOf(items: readonly Item[], id: string): PartRow[] {
  const find = (wanted: string) => items.find((item) => item.id === wanted)
  const following = (before: string) => items.find(({ part }) => part?.after === before)
  const parts: PartRow[] = []
  const isKnown = (wanted: string) => parts.some((row) => row.id === wanted)
  for (let at = find(id); at && !isKnown(at.id); ) {
    parts.unshift(rowOf(at))
    const { part }: Item = at
    at = part && find(part.after)
    if (part && !at) parts.unshift(rowBefore(part))
  }
  for (let next = following(id); next?.part && !isKnown(next.id); next = following(next.id)) {
    if (parts.length === 0) parts.push(rowBefore(next.part))
    parts.push(rowOf(next))
  }
  return parts.length > 1 ? parts : []
}
