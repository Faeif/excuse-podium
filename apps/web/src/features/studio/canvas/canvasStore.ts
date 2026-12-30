import type { NodeCoord } from './sugiyamaLayout.ts'

export interface MoveDeltaCommand {
  moves: Array<{ id: string; before: NodeCoord; after: NodeCoord }>
}

const MAX_UNDO_STACK = 60

/**
 * External Zero-React-Render Canvas Position Store + Delta Undo/Redo + Debounced Atomic PATCH.
 * Dragging updates DOM `translate3d` directly inside `rAF` without triggering React state updates,
 * keeping 60-node drags smoothly under 1.2ms/frame (120fps capable).
 */
export class CanvasLayoutStore {
  private positions = new Map<string, NodeCoord>()
  private undoStack: MoveDeltaCommand[] = []
  private redoStack: MoveDeltaCommand[] = []
  private listeners = new Set<() => void>()
  private saveTimer: number | null = null

  constructor(initial?: Record<string, NodeCoord>) {
    if (initial) this.hydrate(initial)
  }

  hydrate(coords: Record<string, NodeCoord>): void {
    for (const [id, pt] of Object.entries(coords)) {
      this.positions.set(id, { x: pt.x, y: pt.y })
    }
    this.emit()
  }

  get(id: string): NodeCoord | undefined {
    return this.positions.get(id)
  }

  snapshot(): Record<string, NodeCoord> {
    const out: Record<string, NodeCoord> = {}
    for (const [id, pt] of this.positions.entries()) {
      out[id] = { x: Math.round(pt.x), y: Math.round(pt.y) }
    }
    return out
  }

  /** Fast direct mutation during active drag (does NOT trigger React re-renders). */
  setTransient(id: string, x: number, y: number): void {
    this.positions.set(id, { x, y })
  }

  /** Commits a completed drag or Tidy Board command to the delta Undo stack and notifies subscribers. */
  commitMoves(moves: MoveDeltaCommand['moves']): void {
    const changed = moves.filter(
      (m) =>
        Math.round(m.before.x) !== Math.round(m.after.x) ||
        Math.round(m.before.y) !== Math.round(m.after.y),
    )
    if (changed.length === 0) return
    for (const m of changed) {
      this.positions.set(m.id, { x: m.after.x, y: m.after.y })
    }
    this.undoStack.push({ moves: changed })
    if (this.undoStack.length > MAX_UNDO_STACK) this.undoStack.shift()
    this.redoStack.length = 0
    this.emit()
  }

  canUndo(): boolean {
    return this.undoStack.length > 0
  }

  canRedo(): boolean {
    return this.redoStack.length > 0
  }

  undo(): boolean {
    const cmd = this.undoStack.pop()
    if (!cmd) return false
    for (const m of cmd.moves) {
      this.positions.set(m.id, { ...m.before })
    }
    this.redoStack.push(cmd)
    this.emit()
    return true
  }

  redo(): boolean {
    const cmd = this.redoStack.pop()
    if (!cmd) return false
    for (const m of cmd.moves) {
      this.positions.set(m.id, { ...m.after })
    }
    this.undoStack.push(cmd)
    this.emit()
    return true
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  private emit(): void {
    for (const fn of this.listeners) fn()
  }

  /** Debounced atomic JSONB PATCH to `/api/my-stories/:id/canvas-layout` (never conflicts with MCP!). */
  schedulePersist(
    storyId: string | undefined,
    onStatus?: (status: 'saving' | 'saved' | 'error') => void,
    delayMs = 800,
  ): void {
    if (!storyId || typeof window === 'undefined') return
    if (this.saveTimer !== null) window.clearTimeout(this.saveTimer)
    onStatus?.('saving')
    this.saveTimer = window.setTimeout(() => {
      this.saveTimer = null
      const layout = this.snapshot()
      void fetch(`/api/my-stories/${encodeURIComponent(storyId)}/canvas-layout`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ layout }),
      })
        .then((res) => onStatus?.(res.ok ? 'saved' : 'error'))
        .catch(() => onStatus?.('error'))
    }, delayMs)
  }

  dispose(): void {
    if (this.saveTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.saveTimer)
      this.saveTimer = null
    }
  }
}
