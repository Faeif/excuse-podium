import { describe, expect, it } from 'vitest'
import { redisOrderResultStore } from '../src/adapters/orderStore.ts'
import { createOrderBook } from '../src/domain/appOrders.ts'

describe('redisOrderResultStore cross-instance persistence', () => {
  it('allows check_order on a second API instance to read a completed order from Redis', async () => {
    const kv = new Map<string, string>()
    const fakeRedis = {
      async get(key: string) {
        return kv.get(key) ?? null
      },
      async set(key: string, value: string, ...args: unknown[]) {
        const nx = args.includes('NX')
        if (nx && kv.has(key)) return null
        kv.set(key, value)
        return 'OK'
      },
      async del(key: string) {
        return kv.delete(key) ? 1 : 0
      },
    }

    const store = redisOrderResultStore(fakeRedis as never)
    const hold = (async () => async (outcome: { result: { id: string } }) =>
      outcome.result) as never

    const instanceA = createOrderBook(hold, 50, store)
    const instanceB = createOrderBook(hold, 50, store)

    const customer = {
      user: 'user-1',
      settings: 'https://example.com/settings',
      coins: {
        read: async () => ({ perDay: 100, used: 0 }),
        take: async () => true,
        giveBack: async () => {},
      },
      maker: {
        offer: async () => ({
          coins: 5,
          spentOn: 'picture' as const,
          make: async () => ({ usd: 0.01, result: { id: 'pic-99' } }),
          tell: async (id: string) => ({ answer: `Saved ${id}` }),
        }),
      },
    }

    const placed = await instanceA.place(customer as never, 'draw_picture' as never, {})
    expect(placed.isError).toBe(false)
    expect(placed.text).toContain('Saved pic-99')

    // Extract stored order key and verify instance B (empty in-memory map!) resolves it cleanly
    const resultKey = [...kv.keys()].find((k) => k.startsWith('ep:order:result:user-1:'))
    expect(resultKey).toBeDefined()
    const orderId = resultKey?.split(':').pop() ?? ''
    const remote = await instanceB.check('user-1', orderId)
    expect(remote).toEqual({ text: 'Saved pic-99. It cost 5 coins', isError: false })
  })
})
