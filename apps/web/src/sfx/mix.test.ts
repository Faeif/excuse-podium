import { ROOM_PHASES } from '@ep/contracts'
import { describe, expect, test, vi } from 'vitest'
import { computeEffectiveMusicGain, getPhaseMix, PHASE_MIX, VOICE_DUCK_GAIN } from './mix.ts'
import { bindHostAudioShortcuts, HostAudioMixer } from './mixer.ts'

describe('Phase audio mix table (ADR-008)', () => {
  test('defines every RoomPhase + RECORD, rejects NaN, and enforces strictly silent RECORD phase', () => {
    for (const phase of ROOM_PHASES) {
      expect(PHASE_MIX[phase]).toBeDefined()
    }
    const recordCue = getPhaseMix('RECORD')
    expect(recordCue.track).toBeNull()
    expect(recordCue.level).toBe(0)
    expect(recordCue.allowSfx).toBe(false)
    expect(computeEffectiveMusicGain('RECORD', 1, false, false)).toBe(0)
    expect(computeEffectiveMusicGain('SHOWTIME', Number.NaN, false, false)).toBe(0)
  })

  test('ducks music by -18 dB when voice speaks in SHOWTIME', () => {
    const normal = computeEffectiveMusicGain('SHOWTIME', 1.0, false, false)
    const ducked = computeEffectiveMusicGain('SHOWTIME', 1.0, true, false)
    expect(ducked).toBeCloseTo(normal * VOICE_DUCK_GAIN, 3)
    expect(computeEffectiveMusicGain('SHOWTIME', 1.0, false, true)).toBe(0)
  })

  test('stops the active host music loop and silences both output buses during Record', async () => {
    const buffer = {} as AudioBuffer
    const musicSource = {
      loop: false,
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
      disconnect: vi.fn(),
    }
    const gainParam = () => ({
      value: 1,
      cancelScheduledValues: vi.fn(),
      setTargetAtTime: vi.fn(),
      setValueAtTime: vi.fn(),
    })
    const createGain = () => ({ gain: gainParam(), connect: vi.fn() })
    const ctx = {
      currentTime: 1,
      destination: {},
      createGain,
      createAnalyser: () => ({ connect: vi.fn() }),
      createBufferSource: () => musicSource,
      close: vi.fn().mockResolvedValue(undefined),
    } as unknown as AudioContext
    const loadBuffer = vi.fn().mockResolvedValue(buffer)
    const mixer = new HostAudioMixer(() => ctx, { loadBuffer })
    expect(mixer.enablePhaseMusic()).toBe(true)
    await Promise.resolve()
    expect(musicSource.start).toHaveBeenCalledOnce()

    mixer.setPhase('RECORD')

    expect(musicSource.stop).toHaveBeenCalledOnce()
    expect(mixer.getMusicBus()?.gain.setValueAtTime).toHaveBeenCalledWith(0, ctx.currentTime)
    expect(mixer.getSfxBus()?.gain.setValueAtTime).toHaveBeenCalledWith(0, ctx.currentTime)
    mixer.playSfx('whoosh')
    expect(mixer.canPlaySfx()).toBe(false)

    mixer.setPhase('SHOWTIME')
    await Promise.resolve()
    expect(musicSource.start).toHaveBeenCalledTimes(2)
    expect(mixer.getState().muted).toBe(false)
    mixer.dispose()
  })

  test('HostAudioMixer enforces RECORD silence, guards NaN volumes, and binds M mute shortcut', () => {
    const mixer = new HostAudioMixer(() => null)
    mixer.setPhase('SHOWTIME')
    expect(mixer.canPlaySfx()).toBe(true)

    mixer.setVolumes({ music: Number.NaN, sfx: 0.5 })
    expect(mixer.getState().musicVolume).toBe(0.35)
    expect(mixer.getState().sfxVolume).toBe(0.5)

    mixer.setPhase('RECORD')
    expect(mixer.canPlaySfx()).toBe(false)

    mixer.setPhase('LOBBY')
    const listeners: Array<(ev: KeyboardEvent) => void> = []
    const unbind = bindHostAudioShortcuts(mixer, {
      addEventListener: (_t: string, fn: EventListenerOrEventListenerObject) => {
        if (typeof fn === 'function') listeners.push(fn as (ev: KeyboardEvent) => void)
      },
      removeEventListener: () => {},
    } as Pick<Window, 'addEventListener' | 'removeEventListener'>)
    listeners[0]?.({ key: 'm', target: null } as unknown as KeyboardEvent)
    expect(mixer.getState().muted).toBe(true)
    expect(mixer.canPlaySfx()).toBe(false)
    unbind()
    mixer.dispose()
  })

  test('resets musicTrack on failed loadBuffer and tolerates stop() errors during teardown', async () => {
    const buffer = {} as AudioBuffer
    const musicSource = {
      loop: false,
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(() => {
        throw new Error('already stopped')
      }),
      disconnect: vi.fn(),
    }
    const gainParam = () => ({
      value: 1,
      cancelScheduledValues: vi.fn(),
      setTargetAtTime: vi.fn(),
      setValueAtTime: vi.fn(),
    })
    const ctx = {
      currentTime: 1,
      destination: {},
      createGain: () => ({ gain: gainParam(), connect: vi.fn() }),
      createAnalyser: () => ({ connect: vi.fn() }),
      createBufferSource: () => musicSource,
      close: vi.fn().mockResolvedValue(undefined),
    } as unknown as AudioContext
    const loadBuffer = vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(buffer)
    const mixer = new HostAudioMixer(() => ctx, { loadBuffer })
    expect(mixer.enablePhaseMusic()).toBe(true)
    await Promise.resolve()
    expect(musicSource.start).not.toHaveBeenCalled()

    // Retry on same phase succeeds because failed load reset musicTrack
    mixer.setPhase('LOBBY')
    await Promise.resolve()
    expect(musicSource.start).toHaveBeenCalledOnce()
    expect(() => mixer.dispose()).not.toThrow()
  })
})
