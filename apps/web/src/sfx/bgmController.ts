import type { EpisodeBgmSpec } from '@ep/contracts'
import { type MixPhase, VOICE_DUCK_GAIN } from './mix.ts'

export interface ExternalBgmDriver {
  load(spec: EpisodeBgmSpec): Promise<boolean> | boolean
  play(): void
  pause(): void
  /** Volume in normalized `0..1` range (driver maps to Web Audio gain or YouTube `0..100`). */
  setVolume(level: number): void
  dispose(): void
}

export interface BgmStateSnapshot {
  activeSpec: EpisodeBgmSpec
  isPlaying: boolean
  userVolume: number
  effectiveVolume: number
  isSilencedForRecord: boolean
  isVoiceDucked: boolean
  fellBackToPreset: boolean
}

const VOLUME_STORAGE_KEY = 'ep:bgm:user-volume'

export function clampVolume(raw: number, fallback = 0.45): number {
  if (!Number.isFinite(raw)) return fallback
  return Math.max(0, Math.min(1, raw))
}

export function loadPersistedBgmVolume(fallback = 0.45): number {
  try {
    const raw = globalThis.localStorage?.getItem(VOLUME_STORAGE_KEY)
    if (!raw) return fallback
    return clampVolume(Number(raw), fallback)
  } catch {
    return fallback
  }
}

export function savePersistedBgmVolume(volume: number): void {
  try {
    globalThis.localStorage?.setItem(VOLUME_STORAGE_KEY, String(clampVolume(volume)))
  } catch {
    // Ignore storage quota or SSR environments
  }
}

/**
 * Compute effective BGM gain across all sources (`preset`, `youtube`, `uploaded`):
 * - Strictly `0` during `RECORD` (ADR-008: zero speaker bleed into player microphones)
 * - `-18 dB` (`VOICE_DUCK_GAIN = 0.125`) while AI TTS or voice replay is speaking
 */
export function computeHybridBgmVolume(params: {
  userVolume: number
  phase: MixPhase
  voiceActive: boolean
  muted: boolean
}): number {
  if (params.muted || params.phase === 'RECORD' || params.phase === 'CLOSED') {
    return 0
  }
  const base = clampVolume(params.userVolume, 0)
  if (base <= 0) return 0
  return params.voiceActive ? Number((base * VOICE_DUCK_GAIN).toFixed(4)) : base
}

/** Map normalized `0..1` volume to YouTube IFrame API integer `0..100`. */
export function toYouTubeVolumePercent(normalizedVolume: number): number {
  return Math.round(clampVolume(normalizedVolume, 0) * 100)
}

export class HybridBgmController {
  private activeSpec: EpisodeBgmSpec
  private readonly fallbackPreset: Extract<EpisodeBgmSpec, { kind: 'preset' }>
  private readonly drivers: Partial<Record<EpisodeBgmSpec['kind'], ExternalBgmDriver>>
  private activeDriver: ExternalBgmDriver | null = null
  private userVolume: number
  private phase: MixPhase = 'LOBBY'
  private voiceActive = false
  private muted = false
  private isPlaying = false
  private fellBackToPreset = false

  constructor(params: {
    initialSpec: EpisodeBgmSpec
    fallbackPreset?: Extract<EpisodeBgmSpec, { kind: 'preset' }>
    drivers?: Partial<Record<EpisodeBgmSpec['kind'], ExternalBgmDriver>>
    initialUserVolume?: number
  }) {
    this.activeSpec = params.initialSpec
    this.fallbackPreset = params.fallbackPreset ?? {
      kind: 'preset',
      assetId: 'lobby',
      title: 'Excuse Podium Studio Loop',
      defaultVolume: 0.45,
    }
    this.drivers = params.drivers ?? {}
    this.userVolume = clampVolume(
      params.initialUserVolume ?? loadPersistedBgmVolume(params.initialSpec.defaultVolume),
    )
  }

  async loadSpec(spec: EpisodeBgmSpec): Promise<BgmStateSnapshot> {
    this.activeDriver?.pause()
    this.activeSpec = spec
    this.fellBackToPreset = false

    const driver = this.drivers[spec.kind]
    let loaded = false
    if (driver) {
      try {
        loaded = Boolean(await driver.load(spec))
      } catch {
        loaded = false
      }
    }

    if (loaded && driver) {
      this.activeDriver = driver
    } else if (spec.kind !== 'preset') {
      // Auto-fallback to reliable CC0 preset when YouTube embed fails/blocked or GCS audio unavailable
      this.fellBackToPreset = true
      this.activeSpec = this.fallbackPreset
      const presetDriver = this.drivers.preset ?? null
      if (presetDriver) {
        try {
          await presetDriver.load(this.fallbackPreset)
        } catch {
          // Headless fallback
        }
      }
      this.activeDriver = presetDriver
    } else {
      this.activeDriver = null
    }

    this.syncDriver()
    return this.getSnapshot()
  }

  setUserVolume(nextVolume: number): BgmStateSnapshot {
    this.userVolume = clampVolume(nextVolume, this.userVolume)
    savePersistedBgmVolume(this.userVolume)
    this.syncDriver()
    return this.getSnapshot()
  }

  setPhase(phase: MixPhase): BgmStateSnapshot {
    this.phase = phase
    this.syncDriver()
    return this.getSnapshot()
  }

  setVoiceActive(active: boolean): BgmStateSnapshot {
    this.voiceActive = active
    this.syncDriver()
    return this.getSnapshot()
  }

  setMuted(muted: boolean): BgmStateSnapshot {
    this.muted = muted
    this.syncDriver()
    return this.getSnapshot()
  }

  togglePlay(): BgmStateSnapshot {
    this.isPlaying = !this.isPlaying
    this.syncDriver()
    return this.getSnapshot()
  }

  play(): BgmStateSnapshot {
    this.isPlaying = true
    this.syncDriver()
    return this.getSnapshot()
  }

  pause(): BgmStateSnapshot {
    this.isPlaying = false
    this.syncDriver()
    return this.getSnapshot()
  }

  dispose(): void {
    this.isPlaying = false
    for (const d of Object.values(this.drivers)) {
      d?.dispose()
    }
    this.activeDriver = null
  }

  private syncDriver(): void {
    const effective = computeHybridBgmVolume({
      userVolume: this.userVolume,
      phase: this.phase,
      voiceActive: this.voiceActive,
      muted: this.muted,
    })
    this.activeDriver?.setVolume(effective)
    if (this.phase === 'RECORD' || this.phase === 'CLOSED' || !this.isPlaying || effective <= 0) {
      this.activeDriver?.pause()
    } else {
      this.activeDriver?.play()
    }
  }

  getSnapshot(): BgmStateSnapshot {
    const effective = computeHybridBgmVolume({
      userVolume: this.userVolume,
      phase: this.phase,
      voiceActive: this.voiceActive,
      muted: this.muted,
    })
    return {
      activeSpec: this.activeSpec,
      isPlaying: this.isPlaying && effective > 0,
      userVolume: this.userVolume,
      effectiveVolume: effective,
      isSilencedForRecord: this.phase === 'RECORD',
      isVoiceDucked: this.voiceActive && effective > 0,
      fellBackToPreset: this.fellBackToPreset,
    }
  }
}
