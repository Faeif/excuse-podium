import type { SagaBgmMood, SagaSfxTag } from '@ep/contracts'

/**
 * Cinema Orchestral Audio Engine for Saga Mode:
 * - Streams real CC0 orchestral `.m4a` loops on demand (zero initial bundle bloat)
 * - Decodes & caches up to 3 decoded AudioBuffers (LRU eviction for iOS Safari RAM safety)
 * - Smooth 1.2s equal-power crossfades between moods
 * - 100% Neural Human TTS playback with real-time playbackRate & smooth BGM ducking
 *   (ZERO robotic browser speechSynthesis / Siri fallback!)
 * - Tactile layered foley SFX (sword clash, wood slice, crystal crack, footsteps, heartbeat)
 */

const MOOD_AUDIO_URL: Record<SagaBgmMood, string> = {
  academy: '/audio/saga/bgm-academy.m4a',
  midnight: '/audio/saga/bgm-midnight.m4a',
  duel: '/audio/saga/bgm-duel.m4a',
  tension: '/audio/saga/bgm-tension.m4a',
  romance: '/audio/saga/bgm-romance.m4a',
  victory: '/audio/saga/bgm-victory.m4a',
}

const MAX_DECODED_BUFFERS = 3
const CROSSFADE_SEC = 1.2

interface ActiveTrack {
  mood: SagaBgmMood
  source: AudioBufferSourceNode
  gain: GainNode
}

class SagaAudioEngine {
  private ctx: AudioContext | null = null
  private bgmMaster: GainNode | null = null
  private sfxMaster: GainNode | null = null
  private decodedCache = new Map<SagaBgmMood, AudioBuffer>()
  private inflightLoads = new Map<SagaBgmMood, Promise<AudioBuffer | null>>()
  private activeTrack: ActiveTrack | null = null
  private targetMood: SagaBgmMood | null = null
  private loadSeq = 0

  private bgmVolume = 0.45
  private sfxVolume = 0.75
  private muted = false
  private ducked = false
  private ttsAudio: HTMLAudioElement | null = null
  private voiceSpeed = 1.0

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioCtor) return null
      const ctx = new AudioCtor()
      this.ctx = ctx

      this.bgmMaster = ctx.createGain()
      this.sfxMaster = ctx.createGain()
      this.bgmMaster.connect(ctx.destination)
      this.sfxMaster.connect(ctx.destination)
      this.applyMasterGains(0.05)
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {})
    }
    return this.ctx
  }

  private applyMasterGains(tc = 0.16): void {
    if (!this.ctx || !this.bgmMaster || !this.sfxMaster) return
    const now = this.ctx.currentTime
    const duckFactor = this.ducked ? 0.28 : 1
    this.bgmMaster.gain.setTargetAtTime(
      this.muted ? 0 : this.bgmVolume * 0.62 * duckFactor,
      now,
      tc,
    )
    this.sfxMaster.gain.setTargetAtTime(this.muted ? 0 : this.sfxVolume * 0.55, now, 0.08)
  }

  /** Call synchronously inside a user tap/click handler to satisfy iOS Safari AudioContext rules. */
  unlock(): void {
    this.ensureContext()
  }

  setDucked(ducked: boolean): void {
    if (this.ducked === ducked) return
    this.ducked = ducked
    this.applyMasterGains(0.22)
  }

  setVolumes(bgm: number, sfx: number, muted = this.muted): void {
    this.bgmVolume = Math.max(0, Math.min(1, bgm))
    this.sfxVolume = Math.max(0, Math.min(1, sfx))
    this.muted = muted
    this.applyMasterGains(0.14)
  }

  setVoiceSpeed(speed: number): void {
    this.voiceSpeed = Math.max(0.8, Math.min(1.35, speed))
    if (this.ttsAudio) {
      this.ttsAudio.playbackRate = this.voiceSpeed
    }
  }

  private async loadMoodBuffer(ctx: AudioContext, mood: SagaBgmMood): Promise<AudioBuffer | null> {
    const cached = this.decodedCache.get(mood)
    if (cached) {
      // Refresh LRU recency
      this.decodedCache.delete(mood)
      this.decodedCache.set(mood, cached)
      return cached
    }
    const existing = this.inflightLoads.get(mood)
    if (existing) return existing

    const job = (async (): Promise<AudioBuffer | null> => {
      try {
        const res = await fetch(MOOD_AUDIO_URL[mood])
        if (!res.ok) return null
        const raw = await res.arrayBuffer()
        const decoded = await ctx.decodeAudioData(raw.slice(0))
        if (this.decodedCache.size >= MAX_DECODED_BUFFERS) {
          const oldest = this.decodedCache.keys().next().value
          if (oldest && oldest !== this.activeTrack?.mood) {
            this.decodedCache.delete(oldest)
          }
        }
        this.decodedCache.set(mood, decoded)
        return decoded
      } catch {
        return null
      } finally {
        this.inflightLoads.delete(mood)
      }
    })()

    this.inflightLoads.set(mood, job)
    return job
  }

  setMood(mood: SagaBgmMood): void {
    if (this.targetMood === mood && this.activeTrack?.mood === mood) return
    this.targetMood = mood
    const ctx = this.ensureContext()
    if (!ctx || !this.bgmMaster) return
    const seq = ++this.loadSeq

    void this.loadMoodBuffer(ctx, mood).then((buffer) => {
      if (!buffer || seq !== this.loadSeq || this.targetMood !== mood) return
      if (!this.ctx || !this.bgmMaster) return
      const now = this.ctx.currentTime

      // Fade out previous track cleanly
      const prev = this.activeTrack
      if (prev) {
        try {
          prev.gain.gain.cancelScheduledValues(now)
          prev.gain.gain.setValueAtTime(Math.max(0.0001, prev.gain.gain.value), now)
          prev.gain.gain.linearRampToValueAtTime(0.0001, now + CROSSFADE_SEC)
          prev.source.stop(now + CROSSFADE_SEC + 0.08)
        } catch {
          // ignore already-stopped source
        }
      }

      // Crossfade in the new orchestral loop
      const source = this.ctx.createBufferSource()
      source.buffer = buffer
      source.loop = true
      const gain = this.ctx.createGain()
      gain.gain.setValueAtTime(0.0001, now)
      gain.gain.linearRampToValueAtTime(1.0, now + CROSSFADE_SEC)
      source.connect(gain)
      gain.connect(this.bgmMaster)
      source.start(now)
      this.activeTrack = { mood, source, gain }
    })
  }

  stop(): void {
    this.loadSeq += 1
    this.targetMood = null
    if (this.activeTrack && this.ctx) {
      try {
        this.activeTrack.source.stop()
      } catch {
        // ignore
      }
      this.activeTrack = null
    }
    this.stopVoice()
  }

  /**
   * Plays a neural TTS audio clip URL while smoothly ducking orchestral BGM.
   * NEVER falls back to robotic OS speechSynthesis (silent cleanly if URL is null).
   */
  playVoice(url: string | null, speed = this.voiceSpeed): void {
    this.stopVoice()
    if (this.muted || !url) return
    const audio = new Audio(url)
    audio.volume = Math.min(1, Math.max(0.4, this.sfxVolume + 0.15))
    audio.playbackRate = Math.max(0.8, Math.min(1.35, speed))
    this.ttsAudio = audio
    this.setDucked(true)
    const finish = () => {
      if (this.ttsAudio === audio) {
        this.ttsAudio = null
        this.setDucked(false)
      }
    }
    audio.onended = finish
    audio.onerror = finish
    void audio.play().catch(finish)
  }

  stopVoice(): void {
    if (this.ttsAudio) {
      this.ttsAudio.pause()
      this.ttsAudio.currentTime = 0
      this.ttsAudio = null
    }
    this.setDucked(false)
  }

  playSfx(tag: SagaSfxTag | undefined): void {
    if (!tag || tag === 'none' || this.muted || this.sfxVolume <= 0.01) return
    const ctx = this.ensureContext()
    const out = this.sfxMaster
    if (!ctx || !out) return
    const now = ctx.currentTime

    const burstNoise = (
      dur: number,
      filterType: BiquadFilterType,
      freq: number,
      q: number,
      vol: number,
    ) => {
      const bufSize = Math.max(1, Math.floor(ctx.sampleRate * dur))
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate)
      const data = buf.getChannelData(0)
      for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1
      const src = ctx.createBufferSource()
      src.buffer = buf
      const flt = ctx.createBiquadFilter()
      flt.type = filterType
      flt.frequency.value = freq
      flt.Q.value = q
      const gain = ctx.createGain()
      gain.gain.setValueAtTime(vol, now)
      gain.gain.exponentialRampToValueAtTime(0.0008, now + dur)
      src.connect(flt)
      flt.connect(gain)
      gain.connect(out)
      src.start(now)
    }

    switch (tag) {
      case 'sword_clash': {
        burstNoise(0.24, 'bandpass', 2400, 3.2, 0.36)
        for (const freq of [1380, 2110]) {
          const osc = ctx.createOscillator()
          const g = ctx.createGain()
          osc.type = 'triangle'
          osc.frequency.setValueAtTime(freq, now)
          osc.frequency.exponentialRampToValueAtTime(freq * 0.88, now + 0.45)
          g.gain.setValueAtTime(0.14, now)
          g.gain.exponentialRampToValueAtTime(0.0008, now + 0.48)
          osc.connect(g)
          g.connect(out)
          osc.start(now)
          osc.stop(now + 0.5)
        }
        break
      }
      case 'wood_slice': {
        burstNoise(0.14, 'bandpass', 820, 1.5, 0.42)
        const thud = ctx.createOscillator()
        const g = ctx.createGain()
        thud.type = 'sine'
        thud.frequency.setValueAtTime(140, now)
        thud.frequency.exponentialRampToValueAtTime(42, now + 0.16)
        g.gain.setValueAtTime(0.3, now)
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.18)
        thud.connect(g)
        g.connect(out)
        thud.start(now)
        thud.stop(now + 0.2)
        break
      }
      case 'crystal_crack': {
        burstNoise(0.32, 'highpass', 3200, 1.2, 0.3)
        for (const [idx, freq] of [1560, 2090, 2630].entries()) {
          const osc = ctx.createOscillator()
          const g = ctx.createGain()
          osc.type = 'sine'
          osc.frequency.value = freq
          g.gain.setValueAtTime(0.0001, now + idx * 0.03)
          g.gain.linearRampToValueAtTime(0.09, now + idx * 0.03 + 0.015)
          g.gain.exponentialRampToValueAtTime(0.0008, now + idx * 0.03 + 0.42)
          osc.connect(g)
          g.connect(out)
          osc.start(now + idx * 0.03)
          osc.stop(now + idx * 0.03 + 0.45)
        }
        break
      }
      case 'footsteps': {
        burstNoise(0.1, 'lowpass', 280, 1.0, 0.22)
        break
      }
      case 'gasp': {
        burstNoise(0.24, 'bandpass', 1200, 2.2, 0.18)
        break
      }
      case 'crowd_murmur': {
        burstNoise(0.55, 'bandpass', 480, 1.0, 0.15)
        break
      }
      case 'magic_pulse': {
        const osc = ctx.createOscillator()
        const g = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(160, now)
        osc.frequency.exponentialRampToValueAtTime(420, now + 0.48)
        g.gain.setValueAtTime(0.0001, now)
        g.gain.linearRampToValueAtTime(0.16, now + 0.12)
        g.gain.exponentialRampToValueAtTime(0.0008, now + 0.56)
        osc.connect(g)
        g.connect(out)
        osc.start(now)
        osc.stop(now + 0.58)
        break
      }
      case 'heartbeat': {
        for (const offset of [0, 0.24]) {
          const osc = ctx.createOscillator()
          const g = ctx.createGain()
          osc.type = 'sine'
          osc.frequency.setValueAtTime(66, now + offset)
          osc.frequency.exponentialRampToValueAtTime(34, now + offset + 0.16)
          g.gain.setValueAtTime(0.3, now + offset)
          g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.19)
          osc.connect(g)
          g.connect(out)
          osc.start(now + offset)
          osc.stop(now + offset + 0.21)
        }
        break
      }
    }
  }
}

export const sagaAudio = new SagaAudioEngine()
