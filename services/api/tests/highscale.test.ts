import { EventEmitter } from 'node:events'
import type { SSEEvent } from '@ep/contracts'
import { describe, expect, test, vi } from 'vitest'
import { RoomPubSubHub, type SseSubscriber } from '../src/adapters/pubsub.ts'

function createFakePubSubPair() {
  const bus = new EventEmitter()
  const subscriber = Object.assign(new EventEmitter(), {
    subscribe: vi.fn(async (channel: string) => {
      bus.on(channel, (payload: string) => subscriber.emit('message', channel, payload))
    }),
    unsubscribe: vi.fn(async () => undefined),
    quit: vi.fn(async () => 'OK'),
  })
  const publisher = {
    publish: vi.fn(async (channel: string, payload: string) => {
      bus.emit(channel, payload)
      return 1
    }),
    incr: vi.fn(async () => 1),
    expire: vi.fn(async () => 1),
  }
  return { publisher, subscriber, bus }
}

describe('RoomPubSubHub high-scale coalescing & subscriber tracking', () => {
  test('coalesces rapid vote.updated bursts into 1 SSE frame with latest counts', async () => {
    vi.useFakeTimers()
    try {
      const { publisher, subscriber } = createFakePubSubPair()
      const hub = new RoomPubSubHub(publisher as never, subscriber as never, undefined, 250, 100)
      const received: SSEEvent[] = []
      const sub: SseSubscriber = {
        playerId: 'jury-1',
        write: (ev) => {
          received.push(ev)
          return true
        },
        close: () => undefined,
      }

      await hub.subscribe('R327', sub)
      expect(hub.activeSubscriberCount()).toBe(1)

      for (let i = 1; i <= 10; i++) {
        await hub.publish({
          type: 'vote.updated',
          roomCode: 'R327',
          seq: i,
          serverNow: 1_700_000_000_000 + i,
          seat: 1,
          capCount: i,
          savedCount: 2,
        })
      }

      expect(received).toHaveLength(0)
      vi.advanceTimersByTime(100)
      expect(received).toHaveLength(1)
      expect(received[0]).toMatchObject({
        type: 'vote.updated',
        seat: 1,
        capCount: 10,
        savedCount: 2,
        seq: 10,
      })

      await hub.close()
      expect(hub.activeSubscriberCount()).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })

  test('flushes pending coalesced vote.updated immediately before phase.changed', async () => {
    vi.useFakeTimers()
    try {
      const { publisher, subscriber } = createFakePubSubPair()
      const hub = new RoomPubSubHub(publisher as never, subscriber as never, undefined, 250, 250)
      const received: SSEEvent[] = []
      const sub: SseSubscriber = {
        playerId: 'jury-1',
        write: (ev) => {
          received.push(ev)
          return true
        },
        close: () => undefined,
      }

      await hub.subscribe('R327', sub)
      await hub.publish({
        type: 'vote.updated',
        roomCode: 'R327',
        seq: 5,
        serverNow: 1_700_000_000_005,
        seat: 1,
        capCount: 4,
        savedCount: 3,
      })
      await hub.publish({
        type: 'phase.changed',
        roomCode: 'R327',
        seq: 6,
        serverNow: 1_700_000_000_006,
        phase: 'RUNOFF',
        phaseEndsAt: 1_700_000_030_006,
        activeDefendantSeat: null,
      })

      expect(received.map((e) => e.type)).toEqual(['vote.updated', 'phase.changed'])
      expect(received[0]?.seq).toBe(5)
      expect(received[1]?.seq).toBe(6)

      await hub.close()
    } finally {
      vi.useRealTimers()
    }
  })
})
