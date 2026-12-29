import { randomUUID } from 'node:crypto'
import type { AppCoins } from '@ep/contracts'
import { AppError } from '../lib/errors.ts'
import type { createTill } from '../routes/paidOrder.ts'
import { type MakingToolName, type makerFor, type Offer, whyNotMade } from './making.ts'

/** Apps give up on a call after a minute, so what takes longer is asked for again. */
const WAIT_MS = 45_000
const KEPT_MS = 10 * 60_000

export interface OrderAnswer {
  text: string
  isError: boolean
}
type Answer = OrderAnswer

export interface OrderResultStore {
  claimBusy(user: string, orderId: string): Promise<string | null>
  releaseBusy(user: string, orderId: string): Promise<void>
  saveResult(user: string, orderId: string, answer: OrderAnswer): Promise<void>
  getResult(user: string, orderId: string): Promise<OrderAnswer | null>
}
interface Order {
  user: string
  answer: Promise<Answer>
}
interface Customer {
  user: string
  maker: ReturnType<typeof makerFor>
  coins: {
    read: () => Promise<AppCoins>
    take: (coins: number) => Promise<boolean>
    giveBack: (coins: number) => Promise<unknown>
  }
  /** Where the person says how much apps may spend. */
  settings: string
}

const failed = (why: string): Answer => ({ text: `not made: ${why}`, isError: true })

/** What connected apps have made. One thing at a time for each person, within what they allow. */
export function createOrderBook(
  hold: ReturnType<typeof createTill>,
  waitMs = WAIT_MS,
  resultStore?: OrderResultStore,
) {
  const orders = new Map<string, Order>()
  const busy = new Map<string, string>()

  async function whyTooMuch({ coins, settings }: Customer, price: number) {
    const { perDay, used } = await coins.read()
    return perDay === 0
      ? `it costs ${price} coins, and this person has not said that apps may spend any. They can allow it at ${settings}`
      : `it costs ${price} coins, and ${Math.max(0, perDay - used)} of the ${perDay} they allow a day are left. They can change that at ${settings}`
  }

  async function pay(customer: Customer, { coins, spentOn, make, tell }: Offer): Promise<Answer> {
    const { user, coins: allowed } = customer
    if (!(await allowed.take(coins))) return failed(await whyTooMuch(customer, coins))
    let isMade = false
    try {
      const settle = await hold({ user, spentOn, coins })
      const result = await settle(await make())
      if ('error' in result) return failed(result.error)
      isMade = true
      return { text: `${(await tell(result.id)).answer}. It cost ${coins} coins`, isError: false }
    } catch (error) {
      const isPoor = error instanceof AppError && error.status === 402
      return failed(isPoor ? 'they do not have enough coins left' : whyNotMade(error))
    } finally {
      if (!isMade) await allowed.giveBack(coins)
    }
  }

  async function wait(id: string): Promise<Answer> {
    const order = orders.get(id)
    if (!order)
      return failed('nothing is known about this order; find_pictures shows what is there')
    let timer: NodeJS.Timeout | undefined
    const later = new Promise<Answer>((resolve) => {
      timer = setTimeout(
        () => resolve({ text: `still being made; call check_order with "${id}"`, isError: false }),
        waitMs,
      )
    })
    return Promise.race([order.answer, later]).finally(() => clearTimeout(timer))
  }

  return {
    async place(customer: Customer, name: MakingToolName, input: unknown, model?: string) {
      const { user, maker } = customer
      const under = busy.get(user)
      if (under) return failed(`one thing at a time; call check_order with "${under}" first`)
      const id = randomUUID()
      if (resultStore) {
        const remoteBusy = await resultStore.claimBusy(user, id)
        if (remoteBusy) {
          return failed(`one thing at a time; call check_order with "${remoteBusy}" first`)
        }
      }
      busy.set(user, id)
      const answer = maker
        .offer(name, input, model)
        .then((offer) => pay(customer, offer))
        .catch((error: unknown) => failed(whyNotMade(error)))
        .then(async (resolved) => {
          if (resultStore) await resultStore.saveResult(user, id, resolved)
          return resolved
        })
        .finally(() => {
          busy.delete(user)
          if (resultStore) void resultStore.releaseBusy(user, id)
          setTimeout(() => orders.delete(id), KEPT_MS).unref()
        })
      orders.set(id, { user, answer })
      return wait(id)
    },
    check: async (user: string, id: string) => {
      if (orders.get(id)?.user === user) return wait(id)
      if (resultStore) {
        const remote = await resultStore.getResult(user, id)
        if (remote) return remote
      }
      return wait('')
    },
  }
}
export type OrderBook = ReturnType<typeof createOrderBook>
