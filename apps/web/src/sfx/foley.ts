import type { StageSoundId } from '@ep/contracts'
import { wake } from './speakers.ts'

/** A short tone or a burst of noise. Times are in seconds, `peak` is how loud it gets. */
interface Layer {
  tone?: OscillatorType
  noise?: BiquadFilterType
  /** Pitch of the tone or of what is let through of the noise, in hertz. */
  from: number
  to?: number
  at?: number
  for: number
  peak: number
  attack?: number
  /** How narrow the noise is. */
  q?: number
}
interface Recipe {
  layers: readonly Layer[]
  /** Brings quiet recipes up to the others, so that a creator hears them all alike. */
  level?: number
  /** Heard this often, this far apart. */
  times?: number
  every?: number
}

const ding = (from: number, at: number, length = 0.5, peak = 0.16): Layer => ({
  tone: 'sine',
  from,
  at,
  for: length,
  peak,
})
const thud = (from: number, at = 0, peak = 0.5, length = 0.16): Layer => ({
  tone: 'sine',
  from,
  to: from * 0.4,
  at,
  for: length,
  peak,
})
const hiss = (
  noise: BiquadFilterType,
  from: number,
  to: number,
  length: number,
  peak: number,
  more: Partial<Layer> = {},
): Layer => ({ noise, from, to, for: length, peak, ...more })

/** Every sound a story can ask for, made on the spot: there are no files to load or to license. */
export const FOLEY: Record<StageSoundId, Recipe> = {
  ring: {
    level: 1.8,
    layers: [0, 0.08, 0.16, 0.24, 0.32].flatMap((at) => [
      ding(1046, at, 0.07, 0.12),
      ding(1318, at + 0.04, 0.07, 0.12),
    ]),
    times: 2,
    every: 0.9,
  },
  message: { level: 1.4, layers: [ding(988, 0, 0.12), ding(1480, 0.11, 0.35)] },
  shutter: {
    layers: [
      hiss('highpass', 3500, 3500, 0.03, 0.4, { attack: 0.002 }),
      hiss('bandpass', 1800, 900, 0.06, 0.4, { at: 0.09, attack: 0.002 }),
    ],
  },
  typing: {
    level: 2.4,
    layers: [0, 0.09, 0.21, 0.28, 0.4, 0.47, 0.6].map((at, i) =>
      hiss('bandpass', 2200 + (i % 3) * 500, 1500, 0.03, 0.3, { at, attack: 0.002, q: 2 }),
    ),
    times: 2,
    every: 0.75,
  },
  static: { level: 2, layers: [hiss('bandpass', 2600, 3400, 0.7, 0.22, { attack: 0.02, q: 0.6 })] },
  knock: {
    layers: [thud(210, 0, 0.6, 0.08), hiss('bandpass', 700, 300, 0.05, 0.3, { attack: 0.002 })],
    times: 3,
    every: 0.2,
  },
  door: {
    layers: [
      { tone: 'sawtooth', from: 190, to: 340, for: 0.55, peak: 0.035, attack: 0.1 },
      { tone: 'sawtooth', from: 330, to: 230, at: 0.55, for: 0.35, peak: 0.03, attack: 0.05 },
      thud(120, 0.95, 0.35),
    ],
  },
  slam: {
    level: 0.8,
    layers: [
      thud(95, 0, 0.8, 0.35),
      hiss('lowpass', 1800, 200, 0.22, 0.6, { attack: 0.002 }),
      hiss('bandpass', 420, 260, 0.35, 0.12, { at: 0.08 }),
    ],
  },
  steps: {
    layers: [thud(130, 0, 0.35, 0.07), hiss('bandpass', 900, 500, 0.05, 0.14, { attack: 0.003 })],
    times: 4,
    every: 0.42,
  },
  clock: {
    level: 3,
    layers: [
      hiss('bandpass', 3200, 3000, 0.025, 0.4, { attack: 0.001, q: 6 }),
      hiss('bandpass', 2300, 2200, 0.025, 0.4, { at: 0.5, attack: 0.001, q: 6 }),
    ],
    times: 3,
    every: 1,
  },
  bell: { layers: [ding(784, 0, 1.6, 0.2), ding(1571, 0, 0.9, 0.1), ding(2110, 0, 0.5, 0.06)] },
  gong: {
    layers: [
      ding(98, 0, 2.8, 0.35),
      ding(147, 0, 2.2, 0.16),
      ding(233, 0.02, 1.6, 0.1),
      hiss('bandpass', 700, 300, 1.4, 0.08, { attack: 0.05 }),
    ],
  },
  glass: {
    layers: [
      hiss('highpass', 4200, 6000, 0.3, 0.35, { attack: 0.002 }),
      ...[3100, 4300, 2700, 5200, 3700].map((hz, i) => ding(hz, 0.04 + i * 0.07, 0.14, 0.07)),
    ],
  },
  crash: {
    layers: [
      hiss('lowpass', 5000, 300, 0.9, 0.6, { attack: 0.003 }),
      thud(110, 0, 0.6, 0.3),
      ...[620, 910, 480].map((hz, i) => ding(hz, 0.15 + i * 0.13, 0.25, 0.07)),
    ],
  },
  punch: {
    level: 0.8,
    layers: [thud(180, 0, 0.8, 0.12), hiss('lowpass', 2400, 300, 0.09, 0.6, { attack: 0.002 })],
  },
  sword: {
    level: 2.6,
    layers: [
      hiss('bandpass', 2500, 6500, 0.22, 0.35, { attack: 0.03, q: 3 }),
      ding(3520, 0.14, 0.7, 0.05),
      ding(5280, 0.14, 0.5, 0.03),
    ],
  },
  magic: {
    level: 2,
    layers: [
      ...[1047, 1319, 1568, 2093, 2637, 3136].map((hz, i) => ding(hz, i * 0.06, 0.35, 0.06)),
      hiss('highpass', 5000, 8000, 0.7, 0.05, { attack: 0.2 }),
    ],
  },
  boom: {
    level: 0.8,
    layers: [thud(130, 0, 0.9, 0.7), hiss('lowpass', 900, 60, 1.3, 0.7, { attack: 0.005 })],
  },
  thunder: {
    level: 1.8,
    layers: [
      hiss('highpass', 1800, 600, 0.12, 0.35, { attack: 0.004 }),
      hiss('lowpass', 420, 60, 2.6, 0.9, { at: 0.05, attack: 0.08 }),
      hiss('lowpass', 200, 50, 1.4, 0.6, { at: 0.8, attack: 0.3 }),
    ],
  },
  wind: { level: 5, layers: [hiss('bandpass', 260, 720, 2.6, 0.4, { attack: 1.1, q: 2.5 })] },
  splash: {
    level: 2,
    layers: [
      hiss('bandpass', 700, 2600, 0.45, 0.45, { attack: 0.02 }),
      hiss('highpass', 2500, 1500, 0.6, 0.12, { at: 0.18, attack: 0.05 }),
    ],
  },
  bubbles: {
    level: 1.4,
    layers: [0, 0.11, 0.19, 0.33, 0.41, 0.55].map((at, i) => ({
      tone: 'sine' as const,
      from: 340 + (i % 3) * 120,
      to: 900 + (i % 2) * 260,
      at,
      for: 0.07,
      peak: 0.16,
    })),
  },
  sizzle: { level: 1.4, layers: [hiss('highpass', 4200, 5600, 1.8, 0.16, { attack: 0.06 })] },
  crickets: {
    level: 3.5,
    layers: [0, 0.05, 0.1, 0.15].map((at) => ding(4300, at, 0.03, 0.05)),
    times: 4,
    every: 0.5,
  },
  train: {
    level: 3,
    layers: [
      hiss('lowpass', 500, 220, 0.09, 0.6, { attack: 0.004 }),
      hiss('lowpass', 420, 200, 0.09, 0.5, { at: 0.14, attack: 0.004 }),
    ],
    times: 4,
    every: 0.62,
  },
  horn: {
    level: 2,
    layers: [
      { tone: 'square', from: 392, for: 0.45, peak: 0.06, attack: 0.02 },
      { tone: 'square', from: 494, for: 0.45, peak: 0.05, attack: 0.02 },
    ],
  },
  siren: {
    level: 1.8,
    layers: [
      { tone: 'triangle', from: 620, to: 960, for: 0.45, peak: 0.12, attack: 0.05 },
      { tone: 'triangle', from: 960, to: 620, at: 0.45, for: 0.45, peak: 0.12, attack: 0.05 },
    ],
    times: 3,
    every: 0.9,
  },
  whistle: {
    level: 1.5,
    layers: [
      { tone: 'sine', from: 2350, to: 2500, for: 0.12, peak: 0.14 },
      { tone: 'sine', from: 2500, to: 2300, at: 0.2, for: 0.4, peak: 0.14 },
    ],
  },
  coin: { level: 1.5, layers: [ding(1976, 0, 0.08, 0.14), ding(2637, 0.07, 0.5, 0.14)] },
  cash: {
    layers: [
      hiss('bandpass', 1500, 900, 0.07, 0.4, { attack: 0.002 }),
      ding(2093, 0.12, 0.7, 0.14),
      ding(2637, 0.14, 0.6, 0.1),
    ],
  },
  correct: { layers: [ding(784, 0, 0.16, 0.2), ding(1175, 0.13, 0.5, 0.2)] },
  buzzer: {
    layers: [
      { tone: 'sawtooth', from: 147, for: 0.55, peak: 0.12 },
      { tone: 'square', from: 139, for: 0.55, peak: 0.08 },
    ],
  },
  drumroll: {
    layers: [
      ...Array.from({ length: 30 }, (_, i) =>
        hiss('bandpass', 1500, 700, 0.05, 0.1 + i * 0.008, { at: i * 0.05, attack: 0.002 }),
      ),
      hiss('highpass', 4500, 6000, 0.8, 0.35, { at: 1.55, attack: 0.003 }),
      thud(90, 1.55, 0.6, 0.2),
    ],
  },
  rimshot: {
    layers: [
      hiss('bandpass', 1700, 800, 0.07, 0.5, { attack: 0.002 }),
      thud(120, 0.18, 0.7, 0.14),
      hiss('highpass', 5000, 7000, 0.7, 0.28, { at: 0.42, attack: 0.002 }),
    ],
  },
  scratch: {
    level: 2,
    layers: [
      hiss('bandpass', 700, 3400, 0.13, 0.5, { attack: 0.02, q: 3 }),
      hiss('bandpass', 3000, 400, 0.22, 0.5, { at: 0.14, attack: 0.02, q: 3 }),
    ],
  },
  trombone: {
    level: 3,
    layers: [311, 294, 277]
      .map(
        (from, i): Layer => ({
          tone: 'sawtooth',
          from,
          to: from * 0.98,
          at: i * 0.36,
          for: 0.3,
          peak: 0.08,
          attack: 0.05,
        }),
      )
      .concat({
        tone: 'sawtooth',
        from: 262,
        to: 220,
        at: 1.08,
        for: 0.95,
        peak: 0.08,
        attack: 0.05,
      }),
  },
  fanfare: {
    level: 2.6,
    layers: [
      [523, 0, 0.14],
      [523, 0.16, 0.08],
      [523, 0.26, 0.08],
      [659, 0.38, 0.2],
      [784, 0.6, 0.9],
      [1047, 0.6, 0.9],
    ].map(
      ([from = 0, at = 0, length = 0]): Layer => ({
        tone: 'sawtooth',
        from,
        at,
        for: length,
        peak: 0.07,
        attack: 0.02,
      }),
    ),
  },
  applause: {
    level: 2.4,
    layers: [
      hiss('bandpass', 1300, 1500, 2.3, 0.25, { attack: 0.4, q: 0.7 }),
      ...Array.from({ length: 26 }, (_, i) =>
        hiss('bandpass', 1000 + ((i * 370) % 900), 900, 0.03, 0.22, {
          at: 0.1 + ((i * 0.37) % 2),
          attack: 0.002,
        }),
      ),
    ],
  },
  paper: {
    level: 1.6,
    layers: [
      hiss('highpass', 2600, 4200, 0.16, 0.22, { attack: 0.03 }),
      hiss('highpass', 4200, 2400, 0.2, 0.2, { at: 0.2, attack: 0.04 }),
    ],
  },
  stamp: {
    layers: [thud(150, 0, 0.8, 0.14), hiss('lowpass', 1400, 300, 0.09, 0.5, { attack: 0.002 })],
  },
  plop: {
    level: 1.4,
    layers: [{ tone: 'sine', from: 260, to: 900, for: 0.09, peak: 0.35, attack: 0.004 }],
  },
  chime: {
    level: 1.3,
    layers: [1568, 1976, 2349, 3136].map((note, i) => ding(note, i * 0.09, 0.7, 0.1)),
  },
  gasp: {
    level: 1.8,
    layers: [
      hiss('bandpass', 700, 2300, 0.34, 0.3, { attack: 0.16, q: 1.4 }),
      hiss('bandpass', 1100, 3000, 0.3, 0.2, { at: 0.06, attack: 0.14, q: 2 }),
    ],
  },
  rewind: {
    level: 1.4,
    layers: [
      { tone: 'sawtooth', from: 320, to: 1900, for: 0.55, peak: 0.05, attack: 0.03 },
      { tone: 'square', from: 1700, to: 420, at: 0.5, for: 0.3, peak: 0.03 },
      hiss('bandpass', 1500, 4200, 0.7, 0.12, { attack: 0.05, q: 3 }),
    ],
  },
  fireworks: {
    layers: [
      { tone: 'sine', from: 380, to: 1500, for: 0.5, peak: 0.06, attack: 0.1 },
      thud(110, 0.6, 0.7, 0.4),
      hiss('highpass', 5200, 2600, 0.9, 0.16, { at: 0.64, attack: 0.01 }),
    ],
    times: 2,
    every: 0.75,
  },
  zip: {
    level: 1.6,
    layers: [hiss('bandpass', 900, 3800, 0.28, 0.3, { attack: 0.02, q: 5 })],
  },
  heartbeat: {
    level: 1.5,
    layers: [thud(82, 0, 0.75, 0.14), thud(70, 0.2, 0.55, 0.16)],
    times: 3,
    every: 0.85,
  },
  camera: {
    level: 1.4,
    layers: [
      hiss('highpass', 3600, 5200, 0.035, 0.45, { attack: 0.001 }),
      ding(2400, 0.06, 0.06, 0.12),
      hiss('bandpass', 1700, 800, 0.07, 0.38, { at: 0.11, attack: 0.002 }),
    ],
  },
  snore: {
    level: 2.2,
    layers: [
      { tone: 'sawtooth', from: 115, to: 145, for: 0.55, peak: 0.055, attack: 0.18 },
      hiss('bandpass', 320, 480, 0.55, 0.16, { attack: 0.18, q: 3 }),
      hiss('lowpass', 380, 220, 0.45, 0.12, { at: 0.65, attack: 0.08 }),
    ],
  },
  cough: {
    level: 1.8,
    layers: [
      hiss('bandpass', 950, 420, 0.14, 0.55, { attack: 0.008, q: 1.6 }),
      thud(160, 0.01, 0.45, 0.09),
      hiss('bandpass', 880, 380, 0.16, 0.5, { at: 0.22, attack: 0.008, q: 1.6 }),
    ],
  },
  meow: {
    level: 1.6,
    layers: [
      { tone: 'triangle', from: 520, to: 880, for: 0.2, peak: 0.14, attack: 0.03 },
      { tone: 'triangle', from: 880, to: 490, at: 0.2, for: 0.34, peak: 0.13, attack: 0.02 },
    ],
  },
  dog: {
    level: 1.6,
    layers: [
      { tone: 'sawtooth', from: 310, to: 185, for: 0.12, peak: 0.1, attack: 0.008 },
      hiss('bandpass', 820, 420, 0.1, 0.35, { attack: 0.005, q: 2 }),
    ],
    times: 2,
    every: 0.24,
  },
  typewriter: {
    level: 2.2,
    layers: [
      ...[0, 0.08, 0.17, 0.25, 0.35, 0.43].map((at, i) =>
        hiss('bandpass', 2400 + (i % 3) * 450, 1400, 0.028, 0.36, { at, attack: 0.001, q: 2.5 }),
      ),
      ding(2093, 0.56, 0.45, 0.14),
    ],
  },
  cheer: {
    level: 2.2,
    layers: [
      hiss('bandpass', 1100, 1900, 1.8, 0.32, { attack: 0.25, q: 0.9 }),
      ding(523, 0.12, 0.45, 0.08),
      ding(659, 0.2, 0.45, 0.08),
      ding(784, 0.28, 0.6, 0.09),
    ],
  },
}

const POWER = { soft: 0.45, normal: 1, strong: 1.7 } as const
const REST = 0.05
const hisses = new WeakMap<BaseAudioContext, AudioBuffer>()

/** A second of noise, made once and played over and over. */
function noiseIn(ctx: BaseAudioContext): AudioBuffer {
  const made = hisses.get(ctx)
  if (made) return made
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const samples = buffer.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
  hisses.set(ctx, buffer)
  return buffer
}

function playLayer(ctx: BaseAudioContext, output: AudioNode, layer: Layer, startsAt: number) {
  const { tone, noise, from, to = from, at = 0, for: length, peak, attack = 0.006, q = 1 } = layer
  const start = startsAt + at
  const end = start + attack + length
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(peak, start + attack)
  gain.gain.exponentialRampToValueAtTime(0.0001, end)
  gain.connect(output)
  const glide = (pitch: AudioParam) => {
    pitch.setValueAtTime(from, start)
    pitch.exponentialRampToValueAtTime(to, end)
  }
  if (noise) {
    const source = ctx.createBufferSource()
    source.buffer = noiseIn(ctx)
    source.loop = true
    const filter = ctx.createBiquadFilter()
    filter.type = noise
    filter.Q.value = q
    glide(filter.frequency)
    source.connect(filter).connect(gain)
    source.start(start)
    source.stop(end + REST)
  } else {
    const source = ctx.createOscillator()
    source.type = tone ?? 'sine'
    glide(source.frequency)
    source.connect(gain)
    source.start(start)
    source.stop(end + REST)
  }
}

/** How long a sound is heard, in seconds. */
export function soundSeconds(id: StageSoundId): number {
  const { layers, times = 1, every = 0 } = FOLEY[id]
  const once = layers.map(({ at = 0, attack = 0, for: length }) => at + attack + length)
  return every * (times - 1) + Math.max(...once)
}

export function playFoley(
  id: StageSoundId,
  ctx: BaseAudioContext,
  output: AudioNode,
  power: keyof typeof POWER = 'normal',
) {
  if ('resume' in ctx) void wake(ctx as AudioContext)
  const { layers, times = 1, every = 0, level = 1 } = FOLEY[id]
  const loudness = ctx.createGain()
  loudness.gain.value = POWER[power] * level
  loudness.connect(output)
  for (let round = 0; round < times; round++)
    for (const layer of layers) playLayer(ctx, loudness, layer, ctx.currentTime + round * every)
}
