import type { VoiceThrough } from '@ep/contracts'

/** Where a voice is heard: over something, or in a place with walls. */
export type VoiceRoom = VoiceThrough | 'small' | 'large'

interface Room {
  /** Only what lies between these pitches comes through. */
  band?: readonly [low: number, high: number]
  drive?: number
  echo?: { wet: number; seconds: number }
}

const ROOMS: Record<VoiceRoom, Room> = {
  radio: { band: [450, 2800], drive: 3 },
  phone: { band: [300, 3400] },
  hall: { echo: { wet: 0.32, seconds: 1.8 } },
  thought: { band: [120, 4200], echo: { wet: 0.28, seconds: 0.9 } },
  small: { echo: { wet: 0.07, seconds: 0.35 } },
  large: { echo: { wet: 0.16, seconds: 1.2 } },
}

const echoes = new WeakMap<BaseAudioContext, Map<number, AudioBuffer>>()

/** Noise that dies away sounds like walls. Made once for each length. */
function echoOf(ctx: AudioContext, seconds: number): AudioBuffer {
  const made = echoes.get(ctx) ?? new Map<number, AudioBuffer>()
  echoes.set(ctx, made)
  const before = made.get(seconds)
  if (before) return before
  const length = Math.round(ctx.sampleRate * seconds)
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate)
  for (const side of [0, 1]) {
    const samples = buffer.getChannelData(side)
    for (let i = 0; i < length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3
  }
  made.set(seconds, buffer)
  return buffer
}

function filter(ctx: AudioContext, type: BiquadFilterType, pitch: number) {
  const node = ctx.createBiquadFilter()
  node.type = type
  node.frequency.value = pitch
  return node
}

function crackle(ctx: AudioContext, drive: number) {
  const node = ctx.createWaveShaper()
  node.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * drive))
  return node
}

/**
 * Leads a voice through a room to `output`. `pan` is where the speaker stands, from -1 to 1.
 * Close it once the voice is done.
 */
export function openRoom(
  ctx: AudioContext,
  output: AudioNode,
  { room, pan = 0 }: { room?: VoiceRoom | undefined; pan?: number | undefined },
): { input: AudioNode; close: () => void } {
  const { band, drive, echo } = room ? ROOMS[room] : {}
  const input = ctx.createGain()
  const nodes: AudioNode[] = [input]
  const add = (node: AudioNode) => {
    nodes.at(-1)?.connect(node)
    nodes.push(node)
  }
  if (band) {
    add(filter(ctx, 'highpass', band[0]))
    add(filter(ctx, 'lowpass', band[1]))
  }
  if (drive) add(crackle(ctx, drive))
  if (pan) {
    const panner = ctx.createStereoPanner()
    panner.pan.value = pan
    add(panner)
  }
  const dry = nodes.at(-1) as AudioNode
  dry.connect(output)
  if (echo) {
    const walls = ctx.createConvolver()
    walls.buffer = echoOf(ctx, echo.seconds)
    const wet = ctx.createGain()
    wet.gain.value = echo.wet
    dry.connect(walls)
    walls.connect(wet)
    wet.connect(output)
    nodes.push(walls, wet)
  }
  const tail = (echo?.seconds ?? 0) * 1000
  return {
    input,
    close: () =>
      setTimeout(() => {
        for (const node of nodes) node.disconnect()
      }, tail),
  }
}
