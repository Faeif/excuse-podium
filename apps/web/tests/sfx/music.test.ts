import { describe, expect, test } from 'vitest'
import { resolveBgmUrl, resolveStageStingUrl, StageAudioBank } from '../../src/sfx/music.ts'

describe('StageAudioBank & CC0 audio URL resolvers (#36 AI-06)', () => {
  test('resolves all 4 BGM loops and all 5 stage stings plus safe UGC fallback', () => {
    expect(resolveBgmUrl('lobby')).toBe('/audio/bgm-lobby.m4a')
    expect(resolveBgmUrl('tension')).toBe('/audio/bgm-tension.m4a')
    expect(resolveBgmUrl('bed')).toBe('/audio/bgm-bed.m4a')
    expect(resolveBgmUrl('ending')).toBe('/audio/bgm-ending.m4a')

    for (const stageId of [
      'classroom-r301',
      'dorm-night',
      'fantasy-throne',
      'office-meeting',
      'rooftop-mookata',
    ]) {
      expect(resolveStageStingUrl(stageId)).toBe(`/audio/sting-${stageId}.m4a`)
    }
    // Custom UGC stage safely falls back to a valid bundled sting
    expect(resolveStageStingUrl('ugc-mars-cafe')).toBe('/audio/sting-classroom-r301.m4a')
  })

  test('caches decoded AudioBuffers and handles fetch failures gracefully', async () => {
    let calls = 0
    const mockFetch = (async (input: RequestInfo | URL) => {
      calls += 1
      if (String(input).includes('fail')) return new Response(null, { status: 404 })
      return new Response(new Uint8Array([1, 2, 3, 4]), { status: 200 })
    }) as typeof fetch

    const fakeBuffer = { duration: 4 } as AudioBuffer
    const fakeCtx = {
      decodeAudioData: async () => fakeBuffer,
    } as unknown as AudioContext

    const bank = new StageAudioBank(mockFetch)
    const first = await bank.preloadLobby(fakeCtx)
    const second = await bank.loadBuffer(fakeCtx, '/audio/bgm-lobby.m4a')
    expect(first).toBe(fakeBuffer)
    expect(second).toBe(fakeBuffer)
    expect(calls).toBe(1) // Served from cache!
    expect(bank.hasCached('/audio/bgm-lobby.m4a')).toBe(true)

    expect(await bank.loadBuffer(fakeCtx, '/audio/fail.m4a')).toBeNull()
  })
})
