export type SseAcquireResult =
  { ok: true; release: () => void } | { ok: false; reason: 'instance_cap' | 'actor_cap' | 'ip_cap' }

export interface SseSlotTracker {
  tryAcquire(opts: {
    ip: string
    maxPerIp: number
    actorKey?: string | undefined
    maxPerActor?: number | undefined
  }): SseAcquireResult
  activeTotal(): number
}

/**
 * Shared per-instance SSE connection tracker across all streaming routes (`rooms` + `watch`).
 * Returns an idempotent `release()` handle synchronously before stream construction so counters
 * cannot leak even if a client disconnects before `ReadableStream.start()` runs.
 */
export function createSseSlotTracker(maxPerInstance: number): SseSlotTracker {
  const byIp = new Map<string, number>()
  const byActor = new Map<string, number>()
  let total = 0

  return {
    tryAcquire({ ip, maxPerIp, actorKey, maxPerActor }) {
      if (total >= maxPerInstance) return { ok: false, reason: 'instance_cap' }
      if (actorKey && maxPerActor !== undefined && (byActor.get(actorKey) ?? 0) >= maxPerActor) {
        return { ok: false, reason: 'actor_cap' }
      }
      if ((byIp.get(ip) ?? 0) >= maxPerIp) return { ok: false, reason: 'ip_cap' }

      total += 1
      byIp.set(ip, (byIp.get(ip) ?? 0) + 1)
      if (actorKey) byActor.set(actorKey, (byActor.get(actorKey) ?? 0) + 1)

      let released = false
      const release = () => {
        if (released) return
        released = true
        total = Math.max(0, total - 1)
        const curIp = byIp.get(ip) ?? 1
        if (curIp <= 1) byIp.delete(ip)
        else byIp.set(ip, curIp - 1)
        if (actorKey) {
          const curActor = byActor.get(actorKey) ?? 1
          if (curActor <= 1) byActor.delete(actorKey)
          else byActor.set(actorKey, curActor - 1)
        }
      }

      return { ok: true, release }
    },
    activeTotal: () => total,
  }
}
