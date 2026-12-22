import {
  computeEffectiveMusicGain,
  computeEffectiveSfxGain,
  type MixPhase,
  type MusicTrack,
  PHASE_CROSSFADE_SECONDS,
  PHASE_MIX,
} from './mix.ts'
import { resolveBgmUrl, StageAudioBank } from './music.ts'
import { type Cue, playSfxOnBus, setMuted as setSfxMuted } from './sfx.ts'

export interface MixerState {
  phase: MixPhase
  muted: boolean
  voiceVolume: number
  musicVolume: number
  sfxVolume: number
  voiceActive: boolean
  autoDuckOnVoice: boolean
  voicePresenceBoost: boolean
}

export class HostAudioMixer {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private musicGain: GainNode | null = null
  private musicSpeechCarve: BiquadFilterNode | null = null
  private sfxGain: GainNode | null = null
  private voiceGain: GainNode | null = null
  private voicePresenceEq: BiquadFilterNode | null = null
  private voiceAnalyser: AnalyserNode | null = null
  private activeVoiceSource: AudioBufferSourceNode | null = null
  private activeVoiceAbort: AbortController | null = null
  private activeVoiceResolve: ((ok: boolean) => void) | null = null
  private voicePlaybackId = 0
  private musicEnabled = false
  private musicTrack: MusicTrack | null = null
  private musicSource: AudioBufferSourceNode | null = null
  private musicGeneration = 0
  private state: MixerState = {
    phase: 'LOBBY',
    muted: false,
    voiceVolume: 1.0,
    musicVolume: 0.35,
    sfxVolume: 0.75,
    voiceActive: false,
    autoDuckOnVoice: true,
    voicePresenceBoost: true,
  }

  constructor(
    private readonly createContext: () => AudioContext | null = defaultCreateContext,
    private readonly audioBank: Pick<StageAudioBank, 'loadBuffer'> = new StageAudioBank(),
  ) {}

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

      // Music bus -> optional speech-carve EQ (-5 dB @ 2.5 kHz while AI speaks) -> master
      if (typeof ctx.createBiquadFilter === 'function') {
        const carve = ctx.createBiquadFilter()
        carve.type = 'peaking'
        carve.frequency.value = 2500
        carve.Q.value = 0.9
        carve.gain.value = 0
        this.musicSpeechCarve = carve
        this.musicGain.connect(carve)
        carve.connect(this.masterGain)
      } else {
        this.musicGain.connect(this.masterGain)
      }

      this.sfxGain.connect(this.masterGain)

      // Voice bus -> 85 Hz HPF -> +3 dB @ 2.8 kHz presence EQ -> broadcast compressor -> analyser -> master
      let voiceTail: AudioNode = this.voiceGain
      if (typeof ctx.createBiquadFilter === 'function') {
        const hpf = ctx.createBiquadFilter()
        hpf.type = 'highpass'
        hpf.frequency.value = 85

        const presence = ctx.createBiquadFilter()
        presence.type = 'peaking'
        presence.frequency.value = 2800
        presence.Q.value = 1.1
        presence.gain.value = this.state.voicePresenceBoost ? 3.0 : 0
        this.voicePresenceEq = presence

        voiceTail.connect(hpf)
        hpf.connect(presence)
        voiceTail = presence
      }
      if (typeof ctx.createDynamicsCompressor === 'function') {
        const comp = ctx.createDynamicsCompressor()
        comp.threshold.value = -18
        comp.knee.value = 12
        comp.ratio.value = 3
        comp.attack.value = 0.005
        comp.release.value = 0.15
        voiceTail.connect(comp)
        voiceTail = comp
      }
      voiceTail.connect(this.voiceAnalyser)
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
    } else {
      this.applyGains(false)
    }
    void this.updatePhaseMusic()
  }

  enablePhaseMusic(): boolean {
    if (!this.ensureUnlocked()) return false
    this.musicEnabled = true
    void this.updatePhaseMusic()
    return true
  }

  playSfx(cue: Cue): void {
    if (!this.ctx || !this.sfxGain || !this.canPlaySfx()) return
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {})
    }
    playSfxOnBus(cue, this.ctx, this.sfxGain)
  }

  private async updatePhaseMusic(): Promise<void> {
    if (!this.musicEnabled || !this.ctx) return
    const track = PHASE_MIX[this.state.phase].track
    if (track === this.musicTrack) return
    this.stopMusic()
    if (!track) return
    this.musicTrack = track
    const generation = this.musicGeneration
    const ctx = this.ctx
    const buffer = await this.audioBank.loadBuffer(ctx, resolveBgmUrl(track))
    if (!buffer) {
      if (this.musicGeneration === generation) this.musicTrack = null
      return
    }
    if (this.musicGeneration !== generation || this.ctx !== ctx || !this.musicGain) return
    const loop = ctx.createBufferSource()
    loop.buffer = buffer
    loop.loop = true
    loop.connect(this.musicGain)
    loop.start()
    this.musicSource = loop
  }

  private stopMusic(): void {
    this.musicGeneration += 1
    this.musicTrack = null
    if (this.musicSource) {
      try {
        this.musicSource.stop()
      } catch {
        // Ignore already-stopped source
      }
      try {
        this.musicSource.disconnect()
      } catch {
        // Ignore disconnect error
      }
      this.musicSource = null
    }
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

  setVolumes(volumes: { voice?: number; music?: number; sfx?: number }): void {
    if (typeof volumes.voice === 'number' && Number.isFinite(volumes.voice)) {
      this.state.voiceVolume = Math.max(0, Math.min(1, volumes.voice))
    }
    if (typeof volumes.music === 'number' && Number.isFinite(volumes.music)) {
      this.state.musicVolume = Math.max(0, Math.min(1, volumes.music))
    }
    if (typeof volumes.sfx === 'number' && Number.isFinite(volumes.sfx)) {
      this.state.sfxVolume = Math.max(0, Math.min(1, volumes.sfx))
    }
    this.applyGains(false)
  }

  setClarityOptions(opts: { autoDuckOnVoice?: boolean; voicePresenceBoost?: boolean }): void {
    if (typeof opts.autoDuckOnVoice === 'boolean') {
      this.state.autoDuckOnVoice = opts.autoDuckOnVoice
    }
    if (typeof opts.voicePresenceBoost === 'boolean') {
      this.state.voicePresenceBoost = opts.voicePresenceBoost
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
    this.musicEnabled = false
    this.stopMusic()
    this.stopVoice()
    if (this.ctx) {
      void this.ctx.close().catch(() => {})
      this.ctx = null
      this.masterGain = null
      this.musicGain = null
      this.musicSpeechCarve = null
      this.sfxGain = null
      this.voiceGain = null
      this.voicePresenceEq = null
      this.voiceAnalyser = null
    }
  }

  private computeTargets() {
    const shouldCarveMusic =
      this.state.voiceActive &&
      this.state.autoDuckOnVoice &&
      PHASE_MIX[this.state.phase].duckOnVoice
    return {
      masterTarget: this.state.muted ? 0 : 1,
      musicTarget: computeEffectiveMusicGain(
        this.state.phase,
        this.state.musicVolume,
        this.state.voiceActive,
        this.state.muted,
        this.state.autoDuckOnVoice,
      ),
      sfxTarget: computeEffectiveSfxGain(
        this.state.phase,
        this.state.sfxVolume,
        this.state.voiceActive,
        this.state.muted,
        this.state.autoDuckOnVoice,
      ),
      voiceTarget: this.state.muted || this.state.phase === 'RECORD' ? 0 : this.state.voiceVolume,
      musicCarveDb: shouldCarveMusic ? -5.0 : 0,
      voicePresenceDb: this.state.voicePresenceBoost ? 3.0 : 0,
    }
  }

  private applyGains(immediate: boolean): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain || !this.voiceGain) {
      return
    }
    const now = this.ctx.currentTime
    const { masterTarget, musicTarget, sfxTarget, voiceTarget, musicCarveDb, voicePresenceDb } =
      this.computeTargets()
    const pairs: [AudioParam, number][] = [
      [this.masterGain.gain, masterTarget],
      [this.musicGain.gain, musicTarget],
      [this.sfxGain.gain, sfxTarget],
      [this.voiceGain.gain, voiceTarget],
    ]
    if (this.musicSpeechCarve) {
      pairs.push([this.musicSpeechCarve.gain, musicCarveDb])
    }
    if (this.voicePresenceEq) {
      pairs.push([this.voicePresenceEq.gain, voicePresenceDb])
    }
    for (const [param, target] of pairs) {
      param.cancelScheduledValues(now)
      if (immediate) {
        param.setValueAtTime(target, now)
      } else {
        param.setTargetAtTime(target, now, PHASE_CROSSFADE_SECONDS / 3)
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
    if (typeof AudioContext !== 'undefined') return new AudioContext()
    const WebkitCtx = (globalThis as { webkitAudioContext?: new () => AudioContext })
      .webkitAudioContext
    return WebkitCtx ? new WebkitCtx() : null
  } catch {
    return null
  }
}
