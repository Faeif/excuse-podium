import type { Redis } from 'ioredis'
import { z } from 'zod'
import type { OrderAnswer, OrderResultStore } from '../domain/appOrders.ts'
import type { Logger } from '../lib/logger.ts'

const ORDER_RESULT_TTL_SECONDS = 10 * 60
const ORDER_BUSY_TTL_SECONDS = 5 * 60

const StoredAnswer = z.object({
  text: z.string(),
  isError: z.boolean(),
})

const resultKey = (user: string, id: string) => `ep:order:result:${user}:${id}`
const busyKey = (user: string) => `ep:order:busy:${user}`

/**
 * Redis-backed MCP order store so check_order works across stateless Cloud Run instances
 * even when an order completes on one instance and is polled on another.
 */
export function redisOrderResultStore(
  redis: Pick<Redis, 'get' | 'set' | 'del'>,
  logger?: Pick<Logger, 'warn'>,
): OrderResultStore {
  return {
    async claimBusy(user: string, orderId: string): Promise<string | null> {
      try {
        const claimed = await redis.set(busyKey(user), orderId, 'EX', ORDER_BUSY_TTL_SECONDS, 'NX')
        if (claimed === 'OK') return null
        return (await redis.get(busyKey(user))) ?? orderId
      } catch (err) {
        logger?.warn({ err, user }, 'order_store_claim_busy_failed')
        return null
      }
    },
    async releaseBusy(user: string, orderId: string): Promise<void> {
      try {
        const current = await redis.get(busyKey(user))
        if (current === orderId) {
          await redis.del(busyKey(user))
        }
      } catch (err) {
        logger?.warn({ err, user }, 'order_store_release_busy_failed')
      }
    },
    async saveResult(user: string, orderId: string, answer: OrderAnswer): Promise<void> {
      try {
        await redis.set(
          resultKey(user, orderId),
          JSON.stringify(answer),
          'EX',
          ORDER_RESULT_TTL_SECONDS,
        )
      } catch (err) {
        logger?.warn({ err, user, orderId }, 'order_store_save_result_failed')
      }
    },
    async getResult(user: string, orderId: string): Promise<OrderAnswer | null> {
      try {
        const raw = await redis.get(resultKey(user, orderId))
        if (!raw) return null
        const parsed = StoredAnswer.safeParse(JSON.parse(raw))
        return parsed.success ? parsed.data : null
      } catch (err) {
        logger?.warn({ err, user, orderId }, 'order_store_get_result_failed')
        return null
      }
    },
  }
}
