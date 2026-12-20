import {
  computeEffectiveMusicGain,
  type MixPhase,
  PHASE_CROSSFADE_SECONDS,
  PHASE_MIX,
} from './mix.ts'
import { setMuted as setSfxMuted } from './sfx.ts'

export interface MixerState {
  phase: MixPhase
  muted: boolean
  musicVolume: number
  sfxVolume: number
  voiceActive: boolean
}

export class HostAudioMixer {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private musicGain: GainNode | null = null
  private sfxGain: GainNode | null = null
  private voiceGain: GainNode | null = null
  private voiceAnalyser: AnalyserNode | null = null
  private activeVoiceSource: AudioBufferSourceNode | null = null
  private activeVoiceAbort: AbortController | null = null
  private activeVoiceResolve: ((ok: boolean) => void) | null = null
  private voicePlaybackId = 0
  private state: MixerState = {
    phase: 'LOBBY',
    muted: false,
    musicVolume: 0.8,
    sfxVolume: 0.9,
    voiceActive: false,
  }

  constructor(private readonly createContext: () => AudioContext | null = defaultCreateContext) {}

  getState(): MixerState {
    return { ...this.state }
  }

  getMusicBus(): GainNode | null {
    return this.musicGain
  }

  getSfxBus(): GainNode | null {
    return this.sfxGain
  }

  ensureUnlocked(): AudioContext | null {
    if (!this.ctx) {
      const ctx = this.createContext()
      if (!ctx) return null
      this.ctx = ctx
      this.masterGain = ctx.createGain()
      this.musicGain = ctx.createGain()
      this.sfxGain = ctx.createGain()
      this.voiceGain = ctx.createGain()
      this.voiceAnalyser = ctx.createAnalyser()
      this.voiceAnalyser.fftSize = 256

      const { masterTarget, musicTarget, sfxTarget, voiceTarget } = this.computeTargets()
      this.masterGain.gain.value = masterTarget
      this.musicGain.gain.value = musicTarget
      this.sfxGain.gain.value = sfxTarget
      this.voiceGain.gain.value = voiceTarget

      this.musicGain.connect(this.masterGain)
      this.sfxGain.connect(this.masterGain)
      this.voiceGain.connect(this.voiceAnalyser)
      this.voiceAnalyser.connect(this.masterGain)
      this.masterGain.connect(ctx.destination)
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {})
    }
    return this.ctx
  }

  setPhase(phase: MixPhase): void {
    this.state.phase = phase
    if (phase === 'RECORD' || phase === 'CLOSED') {
      this.stopVoice()
      this.applyGains(true)
      return
    }
    this.applyGains(false)
  }

  setMuted(muted: boolean): void {
    this.state.muted = muted
    setSfxMuted(muted)
    this.applyGains(true)
  }

  toggleMute(): boolean {
    this.setMuted(!this.state.muted)
    return this.state.muted
  }

  setVolumes(volumes: { music?: number; sfx?: number }): void {
    if (typeof volumes.music === 'number' && Number.isFinite(volumes.music)) {
      this.state.musicVolume = Math.max(0, Math.min(1, volumes.music))
    }
    if (typeof volumes.sfx === 'number' && Number.isFinite(volumes.sfx)) {
      this.state.sfxVolume = Math.max(0, Math.min(1, volumes.sfx))
    }
    this.applyGains(false)
  }

  canPlaySfx(): boolean {
    return !this.state.muted && PHASE_MIX[this.state.phase].allowSfx
  }

  setVoiceActive(active: boolean): void {
    this.state.voiceActive = active
    this.applyGains(false)
  }

  getVoiceRmsLevel(): number {
    if (!this.voiceAnalyser || !this.state.voiceActive || this.state.muted) return 0
    const samples = new Uint8Array(this.voiceAnalyser.frequencyBinCount)
    this.voiceAnalyser.getByteTimeDomainData(samples)
    let sumSq = 0
    for (let i = 0; i < samples.length; i++) {
      const centered = ((samples[i] ?? 128) - 128) / 128
      sumSq += centered * centered
    }
    return Math.min(1, Math.sqrt(sumSq / Math.max(1, samples.length)) * 3)
  }

  private isSilentPhase(): boolean {
    return this.state.phase === 'RECORD' || this.state.phase === 'CLOSED'
  }

  async playVoiceUrl(url: string, timeoutMs = 4000): Promise<boolean> {
    if (this.isSilentPhase()) return false
    const ctx = this.ensureUnlocked()
    if (!ctx || !this.voiceGain) return false

    this.stopVoice()
    const playbackId = ++this.voicePlaybackId
    const abort = new AbortController()
    this.activeVoiceAbort = abort

    try {
      const signal =
        typeof AbortSignal !== 'undefined' && typeof AbortSignal.any === 'function'
          ? AbortSignal.any([abort.signal, AbortSignal.timeout(timeoutMs)])
          : abort.signal
      const res = await fetch(url, { mode: 'cors', credentials: 'omit', signal })
      if (playbackId !== this.voicePlaybackId || this.isSilentPhase() || this.ctx !== ctx) {
        return false
      }
      if (!res.ok) return false

      const arrayBuf = await res.arrayBuffer()
      if (playbackId !== this.voicePlaybackId || this.ctx !== ctx) return false

      const audioBuf = await ctx.decodeAudioData(arrayBuf.slice(0))
      if (playbackId !== this.voicePlaybackId || this.isSilentPhase() || this.ctx !== ctx) {
        return false
      }

      const src = ctx.createBufferSource()
      src.buffer = audioBuf
      src.connect(this.voiceGain)
      this.activeVoiceSource = src
      this.setVoiceActive(true)

      return await new Promise<boolean>((resolve) => {
        this.activeVoiceResolve = resolve
        src.onended = () => {
          src.disconnect()
          if (playbackId === this.voicePlaybackId && this.activeVoiceSource === src) {
            this.activeVoiceSource = null
            this.activeVoiceAbort = null
            this.activeVoiceResolve = null
            this.setVoiceActive(false)
          }
          resolve(true)
        }
        try {
          src.start(0)
        } catch {
          src.disconnect()
          if (this.activeVoiceSource === src) {
            this.activeVoiceSource = null
            this.activeVoiceResolve = null
            this.setVoiceActive(false)
          }
          resolve(false)
        }
      })
    } catch {
      if (playbackId === this.voicePlaybackId) {
        this.activeVoiceAbort = null
        this.setVoiceActive(false)
      }
      return false
    }
  }

  stopVoice(): void {
    this.voicePlaybackId += 1
    if (this.activeVoiceAbort) {
      this.activeVoiceAbort.abort()
      this.activeVoiceAbort = null
    }
    if (this.activeVoiceSource) {
      const src = this.activeVoiceSource
      this.activeVoiceSource = null
      src.onended = null
      try {
        src.stop()
      } catch {
        // Ignore already-stopped source
      }
      try {
        src.disconnect()
      } catch {
        // Ignore disconnect error
      }
    }
    if (this.activeVoiceResolve) {
      const resolve = this.activeVoiceResolve
      this.activeVoiceResolve = null
      resolve(false)
    }
    if (this.state.voiceActive) {
      this.setVoiceActive(false)
    }
  }

  dispose(): void {
    this.stopVoice()
    if (this.ctx) {
      void this.ctx.close().catch(() => {})
      this.ctx = null
      this.masterGain = null
      this.musicGain = null
      this.sfxGain = null
      this.voiceGain = null
      this.voiceAnalyser = null
    }
  }

  private computeTargets() {
    return {
      masterTarget: this.state.muted ? 0 : 1,
      musicTarget: computeEffectiveMusicGain(
        this.state.phase,
        this.state.musicVolume,
        this.state.voiceActive,
        this.state.muted,
      ),
      sfxTarget: this.canPlaySfx() ? this.state.sfxVolume : 0,
      voiceTarget: this.state.muted || this.state.phase === 'RECORD' ? 0 : 1,
    }
  }

  private applyGains(immediate: boolean): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain || !this.voiceGain) {
      return
    }
    const now = this.ctx.currentTime
    const { masterTarget, musicTarget, sfxTarget, voiceTarget } = this.computeTargets()
    const pairs: [GainNode, number][] = [
      [this.masterGain, masterTarget],
      [this.musicGain, musicTarget],
      [this.sfxGain, sfxTarget],
      [this.voiceGain, voiceTarget],
    ]
    for (const [node, target] of pairs) {
      node.gain.cancelScheduledValues(now)
      if (immediate) {
        node.gain.setValueAtTime(target, now)
      } else {
        node.gain.setTargetAtTime(target, now, PHASE_CROSSFADE_SECONDS / 3)
      }
    }
  }
}

export function bindHostAudioShortcuts(
  mixer: HostAudioMixer,
  target: Pick<Window, 'addEventListener' | 'removeEventListener'> = window,
): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    const el = event.target
    if (
      typeof HTMLElement !== 'undefined' &&
      el instanceof HTMLElement &&
      (el.tagName === 'INPUT' ||
        el.tagName === 'TEXTAREA' ||
        el.tagName === 'SELECT' ||
        el.isContentEditable)
    ) {
      return
    }
    if (event.metaKey || event.ctrlKey || event.altKey) return
    const key = event.key.toLowerCase()
    if (key === 'm') {
      mixer.toggleMute()
    } else if (key === 'u') {
      mixer.ensureUnlocked()
    }
  }
  target.addEventListener('keydown', onKeyDown)
  return () => target.removeEventListener('keydown', onKeyDown)
}

function defaultCreateContext(): AudioContext | null {
  try {
    return typeof AudioContext !== 'undefined' ? new AudioContext() : null
  } catch {
    return null
  }
}
