import type { Redis } from 'ioredis'

const KEPT_SECONDS = 2 * 24 * 60 * 60
const MICRO = 1_000_000

export type ChatPurseTier = 'free' | 'paid'

export interface ChatPurse {
  /** Sets the most a message may cost aside, or says that today's money is used up. */
  hold: (usd: number) => Promise<boolean>
  /** Gives back what the message did not need. */
  settle: (heldUsd: number, usedUsd: number) => Promise<void>
  /** Optional scoped purse separating free-tier trial caps from paying users' safety limit. */
  forTier?: (tier: ChatPurseTier) => ChatPurse
}

function scopedPurse(
  redis: Redis,
  prefix: string,
  dailyUsd: number,
  day: () => string,
): Pick<ChatPurse, 'hold' | 'settle'> {
  const key = () => `${prefix}:${day()}`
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

/** The story chat has its own money for the day, split between free trial and paid safety caps. */
export function chatPurse(
  redis: Redis,
  dailyUsd: number,
  day: () => string = () => new Date().toISOString().slice(0, 10),
  paidDailyUsd = Math.max(dailyUsd, 25),
): ChatPurse {
  const free = scopedPurse(redis, 'ep:spend:chat', dailyUsd, day)
  const paid = scopedPurse(redis, 'ep:spend:chat:paid', paidDailyUsd, day)
  return {
    ...free,
    forTier(tier) {
      return tier === 'paid' ? paid : free
    },
  }
}
