import type { Redis } from 'ioredis'

const KEPT_SECONDS = 2 * 24 * 60 * 60
const MICRO = 1_000_000

export interface ChatPurse {
  /** Sets the most a message may cost aside, or says that today's money is used up. */
  hold: (usd: number) => Promise<boolean>
  /** Gives back what the message did not need. */
  settle: (heldUsd: number, usedUsd: number) => Promise<void>
}

/** The story chat has its own money for the day, so that it can never use up what games need. */
export function chatPurse(
  redis: Redis,
  dailyUsd: number,
  day: () => string = () => new Date().toISOString().slice(0, 10),
): ChatPurse {
  const key = () => `ep:spend:chat:${day()}`
  const add = async (usd: number) => {
    const total = await redis.incrby(key(), Math.round(usd * MICRO))
    await redis.expire(key(), KEPT_SECONDS)
    return total
  }
  return {
    async hold(usd) {
      if ((await add(usd)) <= dailyUsd * MICRO) return true
      await add(-usd)
      return false
    },
    async settle(heldUsd, usedUsd) {
      await add(usedUsd - heldUsd)
    },
  }
}
