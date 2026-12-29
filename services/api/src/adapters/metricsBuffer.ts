import type { Redis } from 'ioredis'

export type StoryMetricField = 'plays' | 'turns' | 'completions' | 'hearts' | 'shares' | 'bounces'

const METRICS_HASH_PREFIX = 'ep:metrics:delta:'
const METRICS_DIRTY_SET = 'ep:metrics:dirty'

/**
 * In-memory counter coalescer that batches per-story engagement increments into a single Redis pipeline
 * every flush window (cutting pay-per-command Upstash Redis usage by 20–50x under load).
 */
export class StoryMetricsBuffer {
  private pending = new Map<string, Partial<Record<StoryMetricField, number>>>()
  private readonly flushIntervalMs: number
  private readonly maxKeys: number
  private readonly redis?: Pick<Redis, 'pipeline'> | undefined
  private timer: ReturnType<typeof setInterval> | null = null

  constructor(opts?: {
    redis?: Pick<Redis, 'pipeline'> | undefined
    flushIntervalMs?: number | undefined
    maxKeys?: number | undefined
  }) {
    this.redis = opts?.redis
    this.flushIntervalMs = opts?.flushIntervalMs ?? 5_000
    this.maxKeys = opts?.maxKeys ?? 500
  }

  record(slug: string, field: StoryMetricField, delta = 1): void {
    if (!slug || delta <= 0) return
    let entry = this.pending.get(slug)
    if (!entry) {
      if (this.pending.size >= this.maxKeys) {
        void this.flush().catch(() => {})
      }
      entry = {}
      this.pending.set(slug, entry)
    }
    entry[field] = (entry[field] ?? 0) + delta
  }

  get pendingStoryCount(): number {
    return this.pending.size
  }

  start(): void {
    if (this.timer) return
    this.timer = setInterval(() => {
      void this.flush().catch(() => {})
    }, this.flushIntervalMs)
    this.timer.unref()
  }

  async stop(): Promise<void> {
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
    await this.flush().catch(() => {})
  }

  async flush(): Promise<number> {
    if (this.pending.size === 0) return 0
    const batch = this.pending
    this.pending = new Map()
    if (!this.redis) return batch.size

    const pipe = this.redis.pipeline()
    const slugs = [...batch.keys()]
    pipe.sadd(METRICS_DIRTY_SET, ...slugs)
    for (const [slug, counters] of batch.entries()) {
      const key = `${METRICS_HASH_PREFIX}${slug}`
      for (const [field, amount] of Object.entries(counters)) {
        if (amount && amount > 0) {
          pipe.hincrby(key, field, amount)
        }
      }
      pipe.expire(key, 3600)
    }
    await pipe.exec()
    return slugs.length
  }
}
