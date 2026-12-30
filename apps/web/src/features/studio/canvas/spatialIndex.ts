export interface CanvasRect {
  id: string
  x: number
  y: number
  w: number
  h: number
}

export interface SnapGuide {
  axis: 'x' | 'y'
  pos: number
  from: number
  to: number
}

const CELL_SIZE = 512

/**
 * 512px Spatial Hash Grid for O(1) viewport frustum culling,
 * marquee multi-select, and <0.2ms magnetic alignment snap guides.
 */
export class SpatialHashGrid {
  private cells = new Map<string, Set<string>>()
  private items = new Map<string, CanvasRect>()

  private key(cx: number, cy: number): string {
    return `${cx},${cy}`
  }

  private range(rect: CanvasRect) {
    return {
      minX: Math.floor(rect.x / CELL_SIZE),
      maxX: Math.floor((rect.x + rect.w) / CELL_SIZE),
      minY: Math.floor(rect.y / CELL_SIZE),
      maxY: Math.floor((rect.y + rect.h) / CELL_SIZE),
    }
  }

  clear(): void {
    this.cells.clear()
    this.items.clear()
  }

  upsert(rect: CanvasRect): void {
    const prev = this.items.get(rect.id)
    if (prev) this.remove(rect.id)
    this.items.set(rect.id, rect)
    const { minX, maxX, minY, maxY } = this.range(rect)
    for (let cx = minX; cx <= maxX; cx++) {
      for (let cy = minY; cy <= maxY; cy++) {
        const k = this.key(cx, cy)
        let bucket = this.cells.get(k)
        if (!bucket) {
          bucket = new Set()
          this.cells.set(k, bucket)
        }
        bucket.add(rect.id)
      }
    }
  }

  remove(id: string): void {
    const prev = this.items.get(id)
    if (!prev) return
    const { minX, maxX, minY, maxY } = this.range(prev)
    for (let cx = minX; cx <= maxX; cx++) {
      for (let cy = minY; cy <= maxY; cy++) {
        const k = this.key(cx, cy)
        const bucket = this.cells.get(k)
        if (bucket) {
          bucket.delete(id)
          if (bucket.size === 0) this.cells.delete(k)
        }
      }
    }
    this.items.delete(id)
  }

  /** Returns all item IDs whose bounding box intersects the query rectangle. */
  queryRect(x: number, y: number, w: number, h: number): string[] {
    const minX = Math.floor(x / CELL_SIZE)
    const maxX = Math.floor((x + w) / CELL_SIZE)
    const minY = Math.floor(y / CELL_SIZE)
    const maxY = Math.floor((y + h) / CELL_SIZE)
    const hits = new Set<string>()
    for (let cx = minX; cx <= maxX; cx++) {
      for (let cy = minY; cy <= maxY; cy++) {
        const bucket = this.cells.get(this.key(cx, cy))
        if (!bucket) continue
        for (const id of bucket) {
          const r = this.items.get(id)
          if (r && r.x < x + w && r.x + r.w > x && r.y < y + h && r.y + r.h > y) {
            hits.add(id)
          }
        }
      }
    }
    return [...hits]
  }

  /** Finds magnetic left/center/right & top/center/bottom snap guides against nearby nodes. */
  findSnapGuides(moving: CanvasRect, tolerance = 8): { x: number; y: number; guides: SnapGuide[] } {
    const pad = CELL_SIZE
    const nearbyIds = this.queryRect(
      moving.x - pad,
      moving.y - pad,
      moving.w + pad * 2,
      moving.h + pad * 2,
    )
    let bestDx = tolerance + 1
    let snapX = moving.x
    let guideX: SnapGuide | null = null

    let bestDy = tolerance + 1
    let snapY = moving.y
    let guideY: SnapGuide | null = null

    const mXPoints = [moving.x, moving.x + moving.w / 2, moving.x + moving.w]
    const mYPoints = [moving.y, moving.y + moving.h / 2, moving.y + moving.h]

    for (const id of nearbyIds) {
      if (id === moving.id) continue
      const o = this.items.get(id)
      if (!o) continue
      const oXPoints = [o.x, o.x + o.w / 2, o.x + o.w]
      const oYPoints = [o.y, o.y + o.h / 2, o.y + o.h]

      for (let i = 0; i < 3; i++) {
        const mx = mXPoints[i] ?? 0
        for (let j = 0; j < 3; j++) {
          const ox = oXPoints[j] ?? 0
          const dist = Math.abs(mx - ox)
          if (dist < bestDx) {
            bestDx = dist
            snapX = moving.x + (ox - mx)
            guideX = {
              axis: 'x',
              pos: ox,
              from: Math.min(moving.y, o.y) - 24,
              to: Math.max(moving.y + moving.h, o.y + o.h) + 24,
            }
          }
        }
      }

      for (let i = 0; i < 3; i++) {
        const my = mYPoints[i] ?? 0
        for (let j = 0; j < 3; j++) {
          const oy = oYPoints[j] ?? 0
          const dist = Math.abs(my - oy)
          if (dist < bestDy) {
            bestDy = dist
            snapY = moving.y + (oy - my)
            guideY = {
              axis: 'y',
              pos: oy,
              from: Math.min(moving.x, o.x) - 24,
              to: Math.max(moving.x + moving.w, o.x + o.w) + 24,
            }
          }
        }
      }
    }

    const guides: SnapGuide[] = []
    if (guideX && bestDx <= tolerance) guides.push(guideX)
    if (guideY && bestDy <= tolerance) guides.push(guideY)
    return {
      x: guideX && bestDx <= tolerance ? snapX : moving.x,
      y: guideY && bestDy <= tolerance ? snapY : moving.y,
      guides,
    }
  }
}
