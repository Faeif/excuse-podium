/**
 * Deterministic cell-based Redis shard router (`hash(roomCode) % shardCount`).
 * Isolates blast radius across Redis cells while keeping 1-shard deployments zero-overhead.
 */
export function resolveShardIndex(roomCode: string, shardCount: number): number {
  if (shardCount <= 1) return 0
  const normalized = roomCode.trim().toUpperCase()
  // FNV-1a 32-bit hash for uniform distribution across 4-char room codes
  let hash = 0x811c9dc5
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0) % shardCount
}

export class RoomShardRouter<T> {
  private readonly shards: readonly T[]

  constructor(shards: readonly T[]) {
    if (shards.length === 0) {
      throw new Error('RoomShardRouter requires at least one shard')
    }
    this.shards = shards
  }

  get shardCount(): number {
    return this.shards.length
  }

  forRoom(roomCode: string): T {
    const idx = resolveShardIndex(roomCode, this.shards.length)
    return this.shards[idx] as T
  }

  all(): readonly T[] {
    return this.shards
  }
}
