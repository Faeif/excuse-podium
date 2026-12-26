import type { StagedSound } from '@ep/contracts'
import { playFoley } from './foley.ts'
// Synthesised SFX via Web Audio: no audio files, no licensing. AudioContext starts on the first user gesture.
import { pageAudio, wake } from './speakers.ts'

export type Cue = 'tap' | 'whoosh' | 'boing' | 'sting' | 'boom' | 'riser' | 'sparkle' | 'heartbeat'

const MUTE_KEY = 'ep.sfx.muted'

function readMuted(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(MUTE_KEY) === '1'
  } catch {
    return false
  }
}

let muted = readMuted()

export const isMuted = () => muted
export function setMuted(value: boolean) {
  muted = value
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(MUTE_KEY, value ? '1' : '0')
  } catch {
    // Ignore storage failures in restricted browsing contexts.
  }
}

function audio(): AudioContext | null {
  const ctx = pageAudio()
  void wake(ctx)
  return ctx
}

export function envelope(
  a: BaseAudioContext,
  peak: number,
  attack: number,
  release: number,
  startTime = a.currentTime,
  output: AudioNode = a.destination,
) {
  const gain = a.createGain()
  gain.gain.setValueAtTime(0.0001, startTime)
  gain.gain.exponentialRampToValueAtTime(peak, startTime + attack)
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + attack + release)
  gain.connect(output)
  return gain
}

function tone(
  a: AudioContext,
  output: AudioNode,
  type: OscillatorType,
  from: number,
  to: number,
  seconds: number,
  peak: number,
  delay = 0,
) {
  const osc = a.createOscillator()
  const t = a.currentTime + delay
  osc.type = type
  osc.frequency.setValueAtTime(from, t)
  osc.frequency.exponentialRampToValueAtTime(to, t + seconds)
  osc.connect(envelope(a, peak, 0.005, seconds, t, output))
  osc.start(t)
  osc.stop(t + seconds + 0.05)
}

function whoosh(a: AudioContext, output: AudioNode) {
  const seconds = 0.38
  const buffer = a.createBuffer(1, Math.ceil(a.sampleRate * seconds), a.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const noise = a.createBufferSource()
  noise.buffer = buffer
  const band = a.createBiquadFilter()
  band.type = 'bandpass'
  band.Q.value = 1.2
  band.frequency.setValueAtTime(300, a.currentTime)
  band.frequency.exponentialRampToValueAtTime(2600, a.currentTime + seconds)
  noise.connect(band).connect(envelope(a, 0.35, 0.12, seconds - 0.12, a.currentTime, output))
  noise.start()
}

const CUES: Record<Cue, (a: AudioContext, output: AudioNode) => void> = {
  tap: (a, output) => tone(a, output, 'sine', 880, 440, 0.08, 0.25),
  whoosh,
  boing: (a, output) => {
    tone(a, output, 'triangle', 180, 420, 0.12, 0.3)
    tone(a, output, 'triangle', 420, 260, 0.18, 0.2, 0.1)
  },
  sting: (a, output) => {
    tone(a, output, 'square', 523, 523, 0.12, 0.08)
    tone(a, output, 'square', 784, 784, 0.22, 0.08, 0.1)
  },
  boom: (a, output) => {
    tone(a, output, 'sine', 150, 38, 0.42, 0.55)
    tone(a, output, 'triangle', 320, 60, 0.12, 0.2)
  },
  riser: (a, output) => {
    tone(a, output, 'sawtooth', 110, 880, 0.55, 0.06)
    tone(a, output, 'sine', 220, 1320, 0.55, 0.12)
  },
  sparkle: (a, output) => {
    for (const [i, note] of [1319, 1568, 2093, 2637].entries())
      tone(a, output, 'sine', note, note, 0.2, 0.07, i * 0.07)
  },
  heartbeat: (a, output) => {
    for (const at of [0, 0.22, 0.95, 1.17]) tone(a, output, 'sine', 70, 42, 0.14, 0.45, at)
  },
}

/** Plays a cue unless muted; also a light haptic tick where supported (Android). */
export function play(cue: Cue) {
  if (muted) return
  if (cue === 'tap' || cue === 'boing') navigator.vibrate?.(8)
  const a = audio()
  if (a) playSfxOnBus(cue, a, a.destination)
}

export function playSfxOnBus(cue: Cue, a: AudioContext, output: AudioNode) {
  try {
    CUES[cue](a, output)
  } catch {
    // Never let audio synthesis errors interrupt gameplay.
  }
}

/** A sound of a story outside a story, such as in the studio. */
export function playSound({ id, power }: StagedSound) {
  const a = muted ? null : audio()
  if (a) playFoley(id, a, a.destination, power)
}
