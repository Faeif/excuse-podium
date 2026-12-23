import { type AirLayer, type SceneTheme, sceneAir, sceneThemes } from '@ep/assets'
import { envelope } from './sfx.ts'

export type ThemeId = keyof typeof sceneThemes
export type AirId = keyof typeof sceneAir

const SAMPLE_RATE = 24_000
const AIR_SECONDS = 12
const FADE_SECONDS = 1.2
const THEME_LOUDNESS = 0.1
const AIR_LOUDNESS = 0.045

const noteHz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

/** Fixed loudness, so no place is louder than another. */
function level(samples: Float32Array<ArrayBuffer>, loudness: number): AudioBuffer {
  const rms = Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length)
  const buffer = new AudioBuffer({
    length: samples.length,
    numberOfChannels: 1,
    sampleRate: SAMPLE_RATE,
  })
  buffer.copyToChannel(
    samples.map((value) => (value * loudness) / (rms || 1)),
    0,
  )
  return buffer
}

/** Renders two rounds and keeps the second, which already carries the tails of the first. */
async function renderLoop(
  seconds: number,
  loudness: number,
  build: (ctx: OfflineAudioContext, startsAt: number) => void,
): Promise<AudioBuffer> {
  const length = Math.round(seconds * SAMPLE_RATE)
  const ctx = new OfflineAudioContext(1, length * 2, SAMPLE_RATE)
  build(ctx, 0)
  build(ctx, length / SAMPLE_RATE)
  const both = await ctx.startRendering()
  return level(both.getChannelData(0).slice(length), loudness)
}

function noise(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.round(seconds * SAMPLE_RATE), SAMPLE_RATE)
  const samples = buffer.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
  return buffer
}

function note(
  ctx: BaseAudioContext,
  wave: OscillatorType,
  hz: number,
  at: number,
  seconds: number,
  peak: number,
  attack = 0.01,
): OscillatorNode {
  const osc = ctx.createOscillator()
  osc.type = wave
  osc.frequency.setValueAtTime(hz, at)
  osc.connect(envelope(ctx, peak, attack, seconds, at))
  osc.start(at)
  osc.stop(at + attack + seconds + 0.05)
  return osc
}

function hat(ctx: BaseAudioContext, at: number) {
  const source = ctx.createBufferSource()
  source.buffer = noise(ctx, 0.08)
  const filter = ctx.createBiquadFilter()
  filter.type = 'highpass'
  filter.frequency.value = 6000
  source.connect(filter).connect(envelope(ctx, 0.05, 0.002, 0.06, at))
  source.start(at)
}

export function renderTheme({ bpm, wave, chords, pluck, bass, beat }: SceneTheme) {
  const step = 60 / bpm / 2
  const bar = pluck.length * step
  return renderLoop(chords.length * bar, THEME_LOUDNESS, (ctx, startsAt) => {
    chords.forEach((chord, index) => {
      const chordAt = startsAt + index * bar
      for (const midi of chord) note(ctx, 'sine', noteHz(midi - 12), chordAt, bar, 0.07, 0.4)
      for (let i = 0; i < pluck.length; i++) {
        const at = chordAt + i * step
        const high = chord[Number(pluck[i])]
        const low = chord[Number(bass[i])]
        if (high) note(ctx, wave, noteHz(high), at, step * 2.5, 0.16)
        if (low) note(ctx, 'triangle', noteHz(low - 24), at, step * 1.5, 0.3)
        if (beat[i] === 'k') {
          note(ctx, 'sine', 110, at, 0.16, 0.4).frequency.exponentialRampToValueAtTime(42, at + 0.1)
        }
        if (beat[i] === 'h') hat(ctx, at)
      }
    })
  })
}

function swell(ctx: BaseAudioContext, { gain, cycles, depth }: AirLayer, startsAt: number) {
  const amp = ctx.createGain()
  amp.gain.value = gain * (1 - depth / 2)
  const lfo = ctx.createOscillator()
  lfo.frequency.value = cycles / AIR_SECONDS
  const amount = ctx.createGain()
  amount.gain.value = (gain * depth) / 2
  lfo.connect(amount).connect(amp.gain)
  lfo.start(startsAt)
  lfo.stop(startsAt + AIR_SECONDS)
  amp.connect(ctx.destination)
  return amp
}

export function renderAir(layers: readonly AirLayer[]) {
  // Both rounds must hear the same noise, or the loop would click where it starts over.
  const recorded = new Map<AirLayer, AudioBuffer>()
  return renderLoop(AIR_SECONDS, AIR_LOUDNESS, (ctx, startsAt) => {
    for (const layer of layers) {
      const amp = swell(ctx, layer, startsAt)
      if (layer.source === 'tone') {
        const osc = ctx.createOscillator()
        osc.frequency.value = Math.round(layer.hz * AIR_SECONDS) / AIR_SECONDS
        osc.connect(amp)
        osc.start(startsAt)
        osc.stop(startsAt + AIR_SECONDS)
        continue
      }
      const hiss = recorded.get(layer) ?? noise(ctx, AIR_SECONDS)
      recorded.set(layer, hiss)
      const source = ctx.createBufferSource()
      source.buffer = hiss
      const filter = ctx.createBiquadFilter()
      filter.type = layer.filter
      filter.frequency.value = layer.hz
      filter.Q.value = layer.q
      source.connect(filter).connect(amp)
      source.start(startsAt)
    }
  })
}

/** Plays one endless loop at a time and fades from the old one to the new one. */
export function createDeck<Id extends string>(
  ctx: AudioContext,
  output: AudioNode,
  render: (id: Id) => Promise<AudioBuffer>,
) {
  const rendered = new Map<Id, Promise<AudioBuffer>>()
  let wanted: Id | null = null
  let fadeOut = () => {}

  function start(buffer: AudioBuffer) {
    const source = ctx.createBufferSource()
    const gain = ctx.createGain()
    source.buffer = buffer
    source.loop = true
    gain.gain.setValueAtTime(0, ctx.currentTime)
    gain.gain.linearRampToValueAtTime(1, ctx.currentTime + FADE_SECONDS)
    source.connect(gain).connect(output)
    source.start()
    return () => {
      gain.gain.cancelScheduledValues(ctx.currentTime)
      gain.gain.setTargetAtTime(0, ctx.currentTime, FADE_SECONDS / 4)
      source.stop(ctx.currentTime + FADE_SECONDS * 2)
      source.onended = () => gain.disconnect()
    }
  }

  return async (id: Id | null): Promise<void> => {
    if (id === wanted) return
    wanted = id
    const loop = id && (rendered.get(id) ?? render(id))
    if (id && loop) rendered.set(id, loop)
    const buffer = await loop
    if (wanted !== id) return
    fadeOut()
    fadeOut = buffer ? start(buffer) : () => {}
  }
}

export const createThemeDeck = (ctx: AudioContext, output: AudioNode) =>
  createDeck<ThemeId>(ctx, output, (id) => renderTheme(sceneThemes[id]))
export const createAirDeck = (ctx: AudioContext, output: AudioNode) =>
  createDeck<AirId>(ctx, output, (id) => renderAir(sceneAir[id]))
