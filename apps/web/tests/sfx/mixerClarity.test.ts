import { describe, expect, test } from 'vitest'
import { computeEffectiveSfxGain, SFX_VOICE_DUCK_GAIN } from '../../src/sfx/mix.ts'
import { HostAudioMixer } from '../../src/sfx/mixer.ts'

function makeFakeAudioParam(initial = 0) {
  let val = initial
  return {
    get value() {
      return val
    },
    set value(v: number) {
      val = v
    },
    cancelScheduledValues: () => {},
    setValueAtTime: (v: number) => {
      val = v
    },
    setTargetAtTime: (v: number) => {
      val = v
    },
  }
}

describe('Broadcast Voice Clarity EQ, SFX -8 dB ducking, and 3-channel mixer', () => {
  test('ducks SFX by -8 dB during voice playback in SHOWTIME and silences in RECORD', () => {
    expect(computeEffectiveSfxGain('SHOWTIME', 0.75, false, false)).toBe(0.75)
    expect(computeEffectiveSfxGain('SHOWTIME', 0.75, true, false)).toBeCloseTo(
      0.75 * SFX_VOICE_DUCK_GAIN,
      4,
    )
    expect(computeEffectiveSfxGain('SHOWTIME', 0.75, true, false, false)).toBe(0.75)
    expect(computeEffectiveSfxGain('RECORD', 0.75, false, false)).toBe(0)
  })

  test('wires voice HPF + 2.8 kHz presence EQ + compressor + music 2.5 kHz speech-carve EQ', () => {
    const biquads: Array<{ type: string; frequency: { value: number }; gain: { value: number } }> =
      []
    let compressorCreated = false

    const fakeCtx = {
      state: 'running',
      currentTime: 0,
      destination: {},
      createGain: () => ({ gain: makeFakeAudioParam(1), connect: () => {}, disconnect: () => {} }),
      createAnalyser: () => ({ fftSize: 256, frequencyBinCount: 128, connect: () => {} }),
      createBiquadFilter: () => {
        const node = {
          type: 'peaking',
          frequency: makeFakeAudioParam(1000),
          Q: makeFakeAudioParam(1),
          gain: makeFakeAudioParam(0),
          connect: () => {},
        }
        biquads.push(node)
        return node
      },
      createDynamicsCompressor: () => {
        compressorCreated = true
        return {
          threshold: makeFakeAudioParam(0),
          knee: makeFakeAudioParam(0),
          ratio: makeFakeAudioParam(1),
          attack: makeFakeAudioParam(0),
          release: makeFakeAudioParam(0),
          connect: () => {},
        }
      },
      close: async () => {},
    } as unknown as AudioContext

    const mixer = new HostAudioMixer(() => fakeCtx)
    mixer.ensureUnlocked()
    expect(compressorCreated).toBe(true)
    // 3 biquads: music speech-carve (2500Hz), voice HPF (85Hz), voice presence (2800Hz)
    expect(biquads.map((b) => b.frequency.value)).toEqual([2500, 85, 2800])
    expect(biquads[2]?.gain.value).toBe(3.0)

    // Voice speaks during SHOWTIME -> music speech-carve dips to -5 dB
    mixer.setPhase('SHOWTIME')
    mixer.setVoiceActive(true)
    expect(biquads[0]?.gain.value).toBe(-5.0)

    // Disabling voicePresenceBoost flattens presence EQ cleanly to 0 dB
    mixer.setClarityOptions({ voicePresenceBoost: false })
    expect(biquads[2]?.gain.value).toBe(0)

    // Independent voice slider clamps cleanly
    mixer.setVolumes({ voice: 0.85, music: 0.25, sfx: 0.6 })
    expect(mixer.getState()).toMatchObject({
      voiceVolume: 0.85,
      musicVolume: 0.25,
      sfxVolume: 0.6,
    })

    mixer.dispose()
  })
})
