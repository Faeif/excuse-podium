import { EpisodeBgmSpec, parseYouTubeVideoId } from '@ep/contracts'
import { describe, expect, test } from 'vitest'
import {
  computeHybridBgmVolume,
  type ExternalBgmDriver,
  HybridBgmController,
  toYouTubeVolumePercent,
} from '../../src/sfx/bgmController.ts'

function makeFakeDriver(shouldLoad = true) {
  const calls: string[] = []
  let lastVolume = -1
  const driver: ExternalBgmDriver = {
    load: () => {
      calls.push('load')
      return shouldLoad
    },
    play: () => calls.push('play'),
    pause: () => calls.push('pause'),
    setVolume: (v) => {
      lastVolume = v
    },
    dispose: () => calls.push('dispose'),
  }
  return { driver, calls, getVolume: () => lastVolume }
}

describe('HybridBgmController, YouTube URL parser, & voice ducking', () => {
  test('parses valid YouTube URLs/IDs and rejects non-YouTube or XSS URLs', () => {
    expect(parseYouTubeVideoId('dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ')
    expect(parseYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=12')).toBe(
      'dQw4w9WgXcQ',
    )
    expect(parseYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ')
    expect(parseYouTubeVideoId('https://youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ')

    expect(parseYouTubeVideoId('https://evil.com/watch?v=dQw4w9WgXcQ')).toBeNull()
    expect(parseYouTubeVideoId('javascript:alert(1)')).toBeNull()
    expect(parseYouTubeVideoId('too-short')).toBeNull()
  })

  test('enforces -18 dB voice ducking, ADR-008 RECORD silence, and YouTube -> preset auto-fallback', async () => {
    expect(
      computeHybridBgmVolume({
        userVolume: 0.8,
        phase: 'SHOWTIME',
        voiceActive: true,
        muted: false,
      }),
    ).toBe(0.1)
    expect(
      computeHybridBgmVolume({
        userVolume: 0.8,
        phase: 'RECORD',
        voiceActive: false,
        muted: false,
      }),
    ).toBe(0)
    expect(toYouTubeVolumePercent(0.48)).toBe(48)

    const ytSpec = EpisodeBgmSpec.parse({
      kind: 'youtube',
      videoId: 'dQw4w9WgXcQ',
      title: 'อย่าถามว่าฉันเป็นใคร',
      defaultVolume: 0.5,
    })

    // YouTube driver fails (e.g. embed disabled) -> automatically falls back to CC0 preset!
    const brokenYt = makeFakeDriver(false)
    const okPreset = makeFakeDriver(true)
    const ctrl = new HybridBgmController({
      initialSpec: ytSpec,
      initialUserVolume: 0.6,
      drivers: { youtube: brokenYt.driver, preset: okPreset.driver },
    })

    const snap = await ctrl.loadSpec(ytSpec)
    expect(snap.fellBackToPreset).toBe(true)
    expect(snap.activeSpec.kind).toBe('preset')

    ctrl.play()
    expect(ctrl.getSnapshot().isPlaying).toBe(true)
    expect(okPreset.getVolume()).toBe(0.6)

    // Voice starts -> ducks to -18 dB
    ctrl.setVoiceActive(true)
    expect(okPreset.getVolume()).toBeCloseTo(0.075, 4)

    // RECORD phase -> immediate silence & pause!
    const recSnap = ctrl.setPhase('RECORD')
    expect(recSnap.isSilencedForRecord).toBe(true)
    expect(recSnap.effectiveVolume).toBe(0)
    expect(okPreset.calls.at(-1)).toBe('pause')
  })
})
