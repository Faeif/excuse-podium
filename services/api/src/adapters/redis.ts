import { Redis } from 'ioredis'

export function createRedisClient(url: string) {
  return new Redis(url, {
    maxRetriesPerRequest: 2,
    connectTimeout: 3_000,
    lazyConnect: false,
  })
}

export async function checkRedis(redis: Redis): Promise<{ ok: boolean; rttMs: number }> {
  const start = performance.now()
  try {
    const res = await redis.ping()
    return { ok: res === 'PONG', rttMs: Math.round(performance.now() - start) }
  } catch {
    return { ok: false, rttMs: Math.round(performance.now() - start) }
  }
}
