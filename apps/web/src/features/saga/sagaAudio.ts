import type { SagaBgmMood, SagaSfxTag } from '@ep/contracts'

/**
 * Cinema Ambient Orchestral Soundscape + Layered Foley SFX + TTS Ducking Engine.
 * Uses a procedural stereo Cathedral Hall ConvolverNode reverb, detuned warm low-pass string pads,
 * sub-cello pedal bass, and soft air room tone — ZERO harsh 8-bit/beepy arpeggios.
 */
interface MoodProfile {
  barSec: number
  chords: readonly (readonly number[])[]
  lowpassHz: number
  timpani: boolean
  warmthGain: number
}

const MOOD_PROFILES: Record<SagaBgmMood, MoodProfile> = {
  academy: {
    barSec: 5.2,
    chords: [
      [45, 52, 57, 64], // Am9 warm open voicing
      [41, 48, 53, 60], // Fmaj7
      [43, 50, 55, 62], // G6
      [40, 47, 52, 59], // Em7
    ],
    lowpassHz: 560,
    timpani: false,
    warmthGain: 0.14,
  },
  midnight: {
    barSec: 6.4,
    chords: [
      [38, 45, 50, 57], // Dm9 deep nocturnal
      [36, 43, 48, 55], // Csus2
      [34, 41, 46, 53], // Bbmaj7
      [33, 40, 45, 52], // A5
    ],
    lowpassHz: 420,
    timpani: false,
    warmthGain: 0.13,
  },
  duel: {
    barSec: 3.4,
    chords: [
      [33, 40, 45, 52], // A minor power
      [31, 38, 43, 50], // G5
      [29, 36, 41, 48], // F5
      [28, 35, 40, 47], // E5
    ],
    lowpassHz: 780,
    timpani: true,
    warmthGain: 0.16,
  },
  tension: {
    barSec: 4.4,
    chords: [
      [35, 42, 47, 53], // Bm(b5)
      [34, 41, 46, 52], // Bb dim tension
      [33, 40, 45, 51], // A dim
      [32, 39, 44, 50], // G# dim
    ],
    lowpassHz: 520,
    timpani: true,
    warmthGain: 0.14,
  },
  romance: {
    barSec: 5.8,
    chords: [
      [41, 48, 53, 57], // Fmaj7
      [43, 50, 55, 59], // G6
      [40, 47, 52, 55], // Em7
      [45, 52, 57, 60], // Am7
    ],
    lowpassHz: 490,
    timpani: false,
    warmthGain: 0.13,
  },
  victory: {
    barSec: 4.6,
    chords: [
      [36, 43, 48, 55], // Cmaj9
      [41, 48, 53, 60], // Fmaj9
      [43, 50, 55, 62], // Gsus4
      [48, 55, 60, 64], // C triumphant
    ],
    lowpassHz: 720,
    timpani: true,
    warmthGain: 0.15,
  },
}

function midiToHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12)
}

function createHallImpulse(ctx: AudioContext, durationSec = 2.4): AudioBuffer {
  const rate = ctx.sampleRate
  const length = Math.floor(rate * durationSec)
  const buf = ctx.createBuffer(2, length, rate)
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch)
    let lp = 0
    for (let i = 0; i < length; i++) {
      const t = i / length
      const decay = (1 - t) ** 2.6
      const white = Math.random() * 2 - 1
      // One-pole lowpass inside impulse so reverb tail is velvety dark, never metallic
      lp = lp * 0.78 + white * 0.22
      data[i] = lp * decay
    }
  }
  return buf
}

class SagaAudioEngine {
  private ctx: AudioContext | null = null
  private bgmMaster: GainNode | null = null
  private bgmReverb: ConvolverNode | null = null
  private sfxMaster: GainNode | null = null
  private airNode: AudioBufferSourceNode | null = null
  private currentMood: SagaBgmMood | null = null
  private timer: number | null = null
  private barIndex = 0
  private bgmVolume = 0.45
  private sfxVolume = 0.75
  private muted = false
  private ducked = false
  private ttsAudio: HTMLAudioElement | null = null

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
      this.bgmReverb = ctx.createConvolver()
      this.bgmReverb.buffer = createHallImpulse(ctx, 2.5)

      const wet = ctx.createGain()
      wet.gain.value = 0.58
      const dry = ctx.createGain()
      dry.gain.value = 0.52

      this.bgmMaster.connect(dry)
      dry.connect(ctx.destination)
      this.bgmMaster.connect(this.bgmReverb)
      this.bgmReverb.connect(wet)
      wet.connect(ctx.destination)

      this.sfxMaster.connect(ctx.destination)
      this.sfxMaster.connect(this.bgmReverb)

      this.applyMasterGains(0.05)
      this.startAirBed(ctx)
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {})
    }
    return this.ctx
  }

  private startAirBed(ctx: AudioContext): void {
    if (this.airNode || !this.bgmMaster) return
    const len = ctx.sampleRate * 4
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const ch = buf.getChannelData(0)
    let b0 = 0
    let b1 = 0
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1
      b0 = 0.995 * b0 + w * 0.05
      b1 = 0.98 * b1 + b0 * 0.08
      ch[i] = b1
    }
    const src = ctx.createBufferSource()
    src.buffer = buf
    src.loop = true
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 260
    const gain = ctx.createGain()
    gain.gain.value = 0.14
    src.connect(lp)
    lp.connect(gain)
    gain.connect(this.bgmMaster)
    src.start()
    this.airNode = src
  }

  private applyMasterGains(tc = 0.18): void {
    if (!this.ctx || !this.bgmMaster || !this.sfxMaster) return
    const now = this.ctx.currentTime
    const duckFactor = this.ducked ? 0.35 : 1
    this.bgmMaster.gain.setTargetAtTime(
      this.muted ? 0 : this.bgmVolume * 0.34 * duckFactor,
      now,
      tc,
    )
    this.sfxMaster.gain.setTargetAtTime(this.muted ? 0 : this.sfxVolume * 0.45, now, 0.08)
  }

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
    this.applyMasterGains(0.15)
  }

  setMood(mood: SagaBgmMood): void {
    if (this.currentMood === mood && this.timer !== null) return
    this.currentMood = mood
    if (this.timer !== null) {
      window.clearInterval(this.timer)
      this.timer = null
    }
    const ctx = this.ensureContext()
    if (!ctx) return
    const profile = MOOD_PROFILES[mood]
    this.barIndex = 0
    this.playBar(profile)
    this.timer = window.setInterval(() => this.playBar(profile), Math.round(profile.barSec * 1000))
  }

  stop(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer)
      this.timer = null
    }
    this.currentMood = null
    this.stopVoice()
  }

  private playBar(profile: MoodProfile): void {
    const ctx = this.ctx
    const out = this.bgmMaster
    if (!ctx || !out || ctx.state !== 'running' || this.muted || this.bgmVolume <= 0.01) return

    const now = ctx.currentTime
    const chord = profile.chords[this.barIndex % profile.chords.length]
    this.barIndex += 1
    if (!chord) return

    const dur = profile.barSec * 1.28

    // 1. Lush Detuned Warm String Ensemble (pure triangle + sine, velvety low-pass swell)
    for (let idx = 0; idx < chord.length; idx++) {
      const midi = chord[idx]
      if (midi === undefined) continue
      const freq = midiToHz(midi)
      for (const detuneCents of [-6, 6]) {
        const osc = ctx.createOscillator()
        const filter = ctx.createBiquadFilter()
        const gain = ctx.createGain()
        osc.type = idx === 0 ? 'sine' : 'triangle'
        osc.frequency.value = freq
        osc.detune.value = detuneCents
        filter.type = 'lowpass'
        filter.Q.value = 0.7
        filter.frequency.setValueAtTime(profile.lowpassHz * 0.65, now)
        filter.frequency.linearRampToValueAtTime(profile.lowpassHz * 1.15, now + dur * 0.45)
        filter.frequency.linearRampToValueAtTime(profile.lowpassHz * 0.7, now + dur)

        const voicePeak = profile.warmthGain / chord.length
        gain.gain.setValueAtTime(0.0001, now)
        gain.gain.linearRampToValueAtTime(voicePeak, now + 1.15)
        gain.gain.setValueAtTime(voicePeak * 0.9, now + dur * 0.65)
        gain.gain.exponentialRampToValueAtTime(0.0001, now + dur)

        osc.connect(filter)
        filter.connect(gain)
        gain.connect(out)
        osc.start(now)
        osc.stop(now + dur + 0.08)
      }
    }

    // 2. Deep Cello Sub-Pedal (1 octave below chord root for cinematic weight)
    const rootMidi = chord[0]
    if (rootMidi !== undefined) {
      const cello = ctx.createOscillator()
      const cGain = ctx.createGain()
      cello.type = 'sine'
      cello.frequency.value = midiToHz(Math.max(24, rootMidi - 12))
      cGain.gain.setValueAtTime(0.0001, now)
      cGain.gain.linearRampToValueAtTime(0.16, now + 0.9)
      cGain.gain.exponentialRampToValueAtTime(0.0001, now + dur)
      cello.connect(cGain)
      cGain.connect(out)
      cello.start(now)
      cello.stop(now + dur + 0.08)
    }

    // 3. Distant Orchestral Timpani Swell for Duel / Tension / Victory (deep boom, never beepy)
    if (profile.timpani) {
      for (const offsetFrac of [0, 0.5]) {
        const t0 = now + profile.barSec * offsetFrac
        const drum = ctx.createOscillator()
        const dGain = ctx.createGain()
        drum.type = 'sine'
        drum.frequency.setValueAtTime(64, t0)
        drum.frequency.exponentialRampToValueAtTime(34, t0 + 0.35)
        dGain.gain.setValueAtTime(0.0001, t0)
        dGain.gain.linearRampToValueAtTime(0.22, t0 + 0.025)
        dGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.48)
        drum.connect(dGain)
        dGain.connect(out)
        drum.start(t0)
        drum.stop(t0 + 0.52)
      }
    }
  }

  /** Plays a pre-fetched MP3 ObjectURL or falls back to native Web Speech synthesis, smoothly ducking BGM. */
  playVoice(url: string | null, fallbackText?: string, locale: 'th' | 'en' = 'th'): void {
    this.stopVoice()
    if (this.muted) return
    if (url) {
      const audio = new Audio(url)
      audio.volume = Math.min(1, Math.max(0.35, this.sfxVolume + 0.15))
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
      return
    }
    if (fallbackText && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        const utter = new SpeechSynthesisUtterance(fallbackText)
        utter.lang = locale === 'th' ? 'th-TH' : 'en-US'
        utter.rate = 1.02
        utter.volume = Math.min(1, this.sfxVolume + 0.1)
        this.setDucked(true)
        utter.onend = () => this.setDucked(false)
        utter.onerror = () => this.setDucked(false)
        window.speechSynthesis.speak(utter)
      } catch {
        this.setDucked(false)
      }
    }
  }

  stopVoice(): void {
    if (this.ttsAudio) {
      this.ttsAudio.pause()
      this.ttsAudio.currentTime = 0
      this.ttsAudio = null
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel()
      } catch {
        // ignore
      }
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
        burstNoise(0.24, 'bandpass', 2400, 3.2, 0.38)
        for (const freq of [1380, 2110]) {
          const osc = ctx.createOscillator()
          const g = ctx.createGain()
          osc.type = 'triangle'
          osc.frequency.setValueAtTime(freq, now)
          osc.frequency.exponentialRampToValueAtTime(freq * 0.88, now + 0.48)
          g.gain.setValueAtTime(0.16, now)
          g.gain.exponentialRampToValueAtTime(0.0008, now + 0.5)
          osc.connect(g)
          g.connect(out)
          osc.start(now)
          osc.stop(now + 0.52)
        }
        break
      }
      case 'wood_slice': {
        burstNoise(0.14, 'bandpass', 820, 1.5, 0.45)
        const thud = ctx.createOscillator()
        const g = ctx.createGain()
        thud.type = 'sine'
        thud.frequency.setValueAtTime(140, now)
        thud.frequency.exponentialRampToValueAtTime(42, now + 0.16)
        g.gain.setValueAtTime(0.32, now)
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.18)
        thud.connect(g)
        g.connect(out)
        thud.start(now)
        thud.stop(now + 0.2)
        break
      }
      case 'crystal_crack': {
        burstNoise(0.32, 'highpass', 3200, 1.2, 0.32)
        for (const [idx, freq] of [1560, 2090, 2630].entries()) {
          const osc = ctx.createOscillator()
          const g = ctx.createGain()
          osc.type = 'sine'
          osc.frequency.value = freq
          g.gain.setValueAtTime(0.0001, now + idx * 0.03)
          g.gain.linearRampToValueAtTime(0.1, now + idx * 0.03 + 0.015)
          g.gain.exponentialRampToValueAtTime(0.0008, now + idx * 0.03 + 0.42)
          osc.connect(g)
          g.connect(out)
          osc.start(now + idx * 0.03)
          osc.stop(now + idx * 0.03 + 0.45)
        }
        break
      }
      case 'footsteps': {
        burstNoise(0.1, 'lowpass', 280, 1.0, 0.24)
        break
      }
      case 'gasp': {
        burstNoise(0.24, 'bandpass', 1200, 2.2, 0.2)
        break
      }
      case 'crowd_murmur': {
        burstNoise(0.55, 'bandpass', 480, 1.0, 0.16)
        break
      }
      case 'magic_pulse': {
        const osc = ctx.createOscillator()
        const g = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(160, now)
        osc.frequency.exponentialRampToValueAtTime(420, now + 0.48)
        g.gain.setValueAtTime(0.0001, now)
        g.gain.linearRampToValueAtTime(0.18, now + 0.12)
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
          g.gain.setValueAtTime(0.32, now + offset)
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
