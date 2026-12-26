import { describe, expect, it, vi } from 'vitest'
import { HybridBgmController } from '../../src/sfx/bgmController.ts'
import type { StageAudioBank } from '../../src/sfx/music.ts'
import {
  createWebAudioPresetBgmDriver,
  normalizeBgmTrack,
  resolveStageBgmTrack,
} from '../../src/sfx/webAudioBgmDriver.ts'

describe('webAudioBgmDriver', () => {
  it('maps each official stage to its intended BGM track and normalizes asset IDs', () => {
    expect(resolveStageBgmTrack('classroom-r301')).toBe('tension')
    expect(resolveStageBgmTrack('rooftop-mookata')).toBe('bed')
    expect(resolveStageBgmTrack('fantasy-throne')).toBe('ending')
    expect(resolveStageBgmTrack('unknown-stage')).toBe('lobby')

    expect(normalizeBgmTrack('audio.bgm.tension')).toBe('tension')
    expect(normalizeBgmTrack('bed')).toBe('bed')
    expect(normalizeBgmTrack('invalid')).toBe('lobby')
  })

  it('plays decoded Web Audio loop via HybridBgmController and cleans up on pause/dispose', async () => {
    const start = vi.fn()
    const stop = vi.fn()
    const disconnect = vi.fn()
    const connect = vi.fn()
    const setTargetAtTime = vi.fn()
    const close = vi.fn().mockResolvedValue(undefined)
    const resume = vi.fn().mockResolvedValue(undefined)

    const fakeSource = {
      buffer: null as AudioBuffer | null,
      loop: false,
      connect,
      start,
      stop,
      disconnect,
    }
    const fakeGain = {
      gain: { value: 1, setTargetAtTime },
      connect: vi.fn(),
      disconnect: vi.fn(),
    }
    const fakeCtx = {
      state: 'suspended' as AudioContextState,
      currentTime: 1.5,
      destination: {},
      resume,
      close,
      createGain: () => fakeGain,
      createBufferSource: () => fakeSource,
    } as unknown as AudioContext

    const fakeBuffer = { duration: 4 } as AudioBuffer
    const loadBuffer = vi.fn().mockResolvedValue(fakeBuffer)
    const fakeBank = { loadBuffer } as unknown as StageAudioBank

    const driver = createWebAudioPresetBgmDriver({
      audioBank: fakeBank,
      createAudioContext: () => fakeCtx,
    })

    const bgm = new HybridBgmController({
      initialSpec: {
        kind: 'preset',
        assetId: 'tension',
        title: 'Room R301',
        defaultVolume: 0.4,
      },
      drivers: { preset: driver },
      initialUserVolume: 0.4,
    })

    await bgm.loadSpec({
      kind: 'preset',
      assetId: 'tension',
      title: 'Room R301',
      defaultVolume: 0.4,
    })
    bgm.play()

    await Promise.resolve()
    await Promise.resolve()

    expect(resume).toHaveBeenCalled()
    expect(loadBuffer).toHaveBeenCalledWith(fakeCtx, '/audio/bgm-tension.m4a')
    expect(fakeSource.loop).toBe(true)
    expect(start).toHaveBeenCalledWith(0)

    bgm.setUserVolume(0.75)
    expect(setTargetAtTime).toHaveBeenCalledWith(0.75, 1.5, 0.04)

    bgm.pause()
    expect(stop).toHaveBeenCalled()

    // Every sound shares one unlocked context, so nobody may close it.
    bgm.dispose()
    expect(close).not.toHaveBeenCalled()
  })

  it('falls back to HTMLAudioElement when AudioContext is unavailable', async () => {
    const play = vi.fn().mockResolvedValue(undefined)
    const pause = vi.fn()
    const fakeAudio = {
      volume: 1,
      currentTime: 0,
      loop: true,
      play,
      pause,
    } as unknown as HTMLAudioElement

    const driver = createWebAudioPresetBgmDriver({
      createAudioContext: () => null,
      createHtmlAudio: () => fakeAudio,
    })

    expect(
      driver.load({
        kind: 'preset',
        assetId: 'bed',
        title: 'Rooftop',
        defaultVolume: 0.5,
      }),
    ).toBe(true)

    driver.setVolume(0.35)
    driver.play()
    expect(play).toHaveBeenCalled()
    expect(fakeAudio.volume).toBe(0.35)

    driver.pause()
    expect(pause).toHaveBeenCalled()

    driver.dispose()
  })
})
