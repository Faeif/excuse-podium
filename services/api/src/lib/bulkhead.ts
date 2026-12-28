import { AppError } from './errors.ts'

export interface Bulkhead {
  run<T>(fn: () => Promise<T>): Promise<T>
  inFlight(): number
}

/**
 * Limits concurrent occupancy of a shared downstream resource (e.g., pg.Pool max=5)
 * so public read bursts shed cleanly with 503 instead of starving critical writes.
 */
export function createBulkhead(maxConcurrent: number, retryAfterSeconds = 2): Bulkhead {
  let active = 0
  return {
    async run<T>(fn: () => Promise<T>): Promise<T> {
      if (active >= maxConcurrent) {
        throw new AppError(503, 'RATE_LIMITED', 'LOAD_SHEDDED', {
          'Retry-After': String(retryAfterSeconds),
        })
      }
      active += 1
      try {
        return await fn()
      } finally {
        active -= 1
      }
    },
    inFlight: () => active,
  }
}
