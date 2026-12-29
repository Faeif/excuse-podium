import type { Redis } from 'ioredis'
import { describe, expect, it, vi } from 'vitest'
import { OpenRoomIndex } from '../src/adapters/openRooms.ts'
import { runLuaScript, scriptSha1 } from '../src/adapters/redisLua.ts'

describe('runLuaScript (EVALSHA + NOSCRIPT fallback)', () => {
  it('uses EVALSHA directly when script is cached on Redis', async () => {
    const script = 'return redis.call("GET", KEYS[1])'
    const evalsha = vi.fn().mockResolvedValue('cached-ok')
    const evalFn = vi.fn()
    const redis = { evalsha, eval: evalFn } as unknown as Pick<Redis, 'eval' | 'evalsha'>

    const res = await runLuaScript(redis, script, 1, 'k1')
    expect(res).toBe('cached-ok')
    expect(evalsha).toHaveBeenCalledWith(scriptSha1(script), 1, 'k1')
    expect(evalFn).not.toHaveBeenCalled()
  })

  it('falls back to EVAL on NOSCRIPT error and propagates other errors', async () => {
    const script = 'return 42'
    const evalsha = vi.fn().mockRejectedValueOnce(new Error('NOSCRIPT No matching script'))
    const evalFn = vi.fn().mockResolvedValue(42)
    const redis = { evalsha, eval: evalFn } as unknown as Pick<Redis, 'eval' | 'evalsha'>

    const res = await runLuaScript(redis, script, 0)
    expect(res).toBe(42)
    expect(evalFn).toHaveBeenCalledWith(script, 0)

    const evalshaErr = vi.fn().mockRejectedValueOnce(new Error('READONLY'))
    await expect(runLuaScript({ evalsha: evalshaErr, eval: evalFn }, script, 0)).rejects.toThrow(
      'READONLY',
    )
  })
})

describe('OpenRoomIndex.recordHeartbeat consolidated Redis calls', () => {
  it('updates stream lease and room presence ZSET in 1 Lua script without O(N^2) MGET storms', async () => {
    const set = vi.fn().mockResolvedValue('OK')
    const evalsha = vi.fn().mockResolvedValue(['ghost-player'])
    const evalFn = vi.fn()
    const fakeRedis = { set, evalsha, eval: evalFn } as unknown as Redis

    const openRooms = new OpenRoomIndex(fakeRedis, 70)
    const missing = await openRooms.recordHeartbeat({
      code: 'R301',
      streamId: 'stream-1',
      actorIds: ['player-1'],
      connectedIds: ['player-1', 'ghost-player'],
      isHost: false,
      isOnline: true,
    })

    expect(missing).toEqual(['ghost-player'])
    expect(set).toHaveBeenCalledTimes(1)
    expect(evalsha).toHaveBeenCalledTimes(1)
  })
})
