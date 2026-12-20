import { ROOM_PHASES } from '@ep/contracts'
import { describe, expect, test } from 'vitest'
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
})
