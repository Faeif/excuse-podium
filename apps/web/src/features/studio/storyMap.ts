import { type CreatedScene, type CreatedStory, FINISH } from '@ep/contracts'

export interface MapEdge {
  from: string
  to: string
}
export interface MapNode {
  id: string
  column: number
  row: number
}

export function nextOf({ after, things = [] }: CreatedScene): string[] {
  if (after.kind === 'go') return [after.next]
  const ways = [...after.options, ...(after.say ? [after.say.believed, after.say.doubted] : [])]
  const doors = things.flatMap(({ door }) => door?.to ?? [])
  return [...new Set([...ways.map(({ next }) => next), ...doors])]
}

/** Where each scene stands: one column further right than the first scene that leads to it. */
export function mapStory({ scenes, map = [] }: CreatedStory) {
  // Players walk between all of these, but one line to each is enough to see that.
  const [hub, ...walkable] = map.map(({ scene }) => scene)
  const waysOf = (scene: CreatedScene) => [
    ...new Set([...nextOf(scene), ...(scene.id === hub ? walkable : [])]),
  ]
  const byId = new Map(scenes.map((scene) => [scene.id, scene]))
  const columns = new Map<string, number>()
  const first = scenes[0]?.id
  if (first) columns.set(first, 0)
  for (const [id, column] of columns) {
    const scene = byId.get(id)
    for (const next of scene ? waysOf(scene) : []) {
      if (byId.has(next) && !columns.has(next)) columns.set(next, column + 1)
    }
  }
  const last = Math.max(0, ...columns.values())
  const rows = new Map<number, number>()
  const place = (id: string, column: number): MapNode => {
    const row = rows.get(column) ?? 0
    rows.set(column, row + 1)
    return { id, column, row }
  }
  // Scenes nothing leads to wait at the start, where they are hard to miss.
  const nodes = [
    ...scenes.map(({ id }) => place(id, columns.get(id) ?? 0)),
    { id: FINISH, column: last + 1, row: 0 },
  ]
  const edges: MapEdge[] = scenes.flatMap((scene) =>
    waysOf(scene).map((to) => ({ from: scene.id, to })),
  )
  return { nodes, edges, columns: last + 2, rows: Math.max(1, ...rows.values()) }
}
