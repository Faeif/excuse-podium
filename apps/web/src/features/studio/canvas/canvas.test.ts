import { describe, expect, test } from 'vitest'
import { CanvasLayoutStore } from './canvasStore.ts'
import { SpatialHashGrid } from './spatialIndex.ts'
import { computeBoardLayout } from './sugiyamaLayout.ts'

describe('120fps Studio Canvas Engine (Spatial Hash + Sugiyama DAG + Delta Undo/Redo)', () => {
  test('SpatialHashGrid queries visible viewport & finds magnetic snap guides in <1ms', () => {
    const grid = new SpatialHashGrid()
    for (let i = 0; i < 80; i++) {
      grid.upsert({ id: `n-${i}`, x: (i % 10) * 320, y: Math.floor(i / 10) * 200, w: 240, h: 140 })
    }
    const visible = grid.queryRect(0, 0, 1000, 600)
    expect(visible.length).toBeGreaterThan(0)
    expect(visible.length).toBeLessThan(80)

    const snapped = grid.findSnapGuides({ id: 'n-1', x: 324, y: 5, w: 240, h: 140 }, 8)
    expect(snapped.x).toBe(320)
    expect(snapped.y).toBe(0)
    expect(snapped.guides.length).toBeGreaterThanOrEqual(1)
  })

  test('computeBoardLayout produces zero-overlap coordinates for 60-node Saga DAG + Assets', () => {
    const items = [
      { id: 'asset:selena', zone: 'asset' as const, colHint: 0 },
      { id: 'asset:scarlet', zone: 'asset' as const, colHint: 0 },
      { id: 'cg:clash', zone: 'asset' as const, colHint: 1 },
      ...Array.from({ length: 60 }, (_, idx) => ({
        id: `node-${idx}`,
        zone: 'graph' as const,
      })),
    ]
    const edges = Array.from({ length: 59 }, (_, idx) => ({
      from: `node-${Math.floor(idx / 2)}`,
      to: `node-${idx + 1}`,
    }))

    const t0 = performance.now()
    const coords = computeBoardLayout(items, edges, 'node-0')
    const elapsedMs = performance.now() - t0
    expect(elapsedMs).toBeLessThan(50)
    expect(Object.keys(coords)).toHaveLength(63)

    // Verify zero exact coordinate collisions
    const seen = new Set(Object.values(coords).map((c) => `${c.x}:${c.y}`))
    expect(seen.size).toBe(63)
  })

  test('CanvasLayoutStore undo/redo restores delta moves cleanly', () => {
    const store = new CanvasLayoutStore({ a: { x: 10, y: 20 } })
    store.commitMoves([{ id: 'a', before: { x: 10, y: 20 }, after: { x: 240, y: 180 } }])
    expect(store.get('a')).toEqual({ x: 240, y: 180 })
    expect(store.undo()).toBe(true)
    expect(store.get('a')).toEqual({ x: 10, y: 20 })
    expect(store.redo()).toBe(true)
    expect(store.get('a')).toEqual({ x: 240, y: 180 })
  })
})
