import { type OwnPicture, ownAsset, readOwnAsset } from '@ep/contracts'

export interface PlacedPicture {
  asset: string
  /** Nothing for a picture of the game. */
  own: OwnPicture | null
  column: number
  row: number
}
export interface Wire {
  from: string
  to: string
}

const LOOSE_PER_ROW = 4
const mean = (numbers: readonly number[]) =>
  numbers.reduce((sum, number) => sum + number, 0) / numbers.length

/** Every picture to the right of what it was drawn from, and those on their own underneath. */
export function layOutPictures(pictures: readonly OwnPicture[]) {
  const mine = new Map(pictures.map((own) => [ownAsset(own.id, own.kind) as string, own]))
  const sourcesOf = (asset: string) =>
    (mine.get(asset)?.recipe?.refs ?? []).filter((ref) => mine.has(ref) || !readOwnAsset(ref))
  const wires: Wire[] = [...mine.keys()].flatMap((to) =>
    [...new Set(sourcesOf(to))].map((from) => ({ from, to })),
  )
  const depths = new Map<string, number>()
  const depthOf = (asset: string): number => {
    const known = depths.get(asset)
    if (known !== undefined) return known
    const depth = Math.max(-1, ...sourcesOf(asset).map(depthOf)) + 1
    depths.set(asset, depth)
    return depth
  }
  const linked = [...new Set(wires.flatMap(({ from, to }) => [from, to]))]
  const rows = new Map<string, number>()
  const place = (asset: string, column: number, row: number): PlacedPicture => {
    rows.set(asset, row)
    return { asset, own: mine.get(asset) ?? null, column, row }
  }
  const placed: PlacedPicture[] = []
  const deepest = Math.max(-1, ...linked.map(depthOf))
  for (let column = 0; column <= deepest; column += 1) {
    let next = 0
    const wanted = linked
      .filter((asset) => depthOf(asset) === column)
      .map((asset) => ({
        asset,
        row: column === 0 ? 0 : mean(sourcesOf(asset).map((ref) => rows.get(ref) ?? 0)),
      }))
      .toSorted((a, b) => a.row - b.row)
    for (const { asset, row } of wanted) {
      const free = Math.max(next, row)
      placed.push(place(asset, column, free))
      next = free + 1
    }
  }
  const below = Math.max(0, ...placed.map(({ row }) => Math.ceil(row) + 1))
  const loose = [...mine.keys()].filter((asset) => !rows.has(asset))
  const others = loose.map((asset, index) =>
    place(asset, index % LOOSE_PER_ROW, below + Math.floor(index / LOOSE_PER_ROW)),
  )
  const all = [...placed, ...others]
  return {
    placed: all,
    wires,
    columns: Math.max(0, ...all.map(({ column }) => column + 1)),
    rows: Math.max(0, ...all.map(({ row }) => row + 1)),
  }
}
