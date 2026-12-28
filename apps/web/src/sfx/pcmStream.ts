const SAMPLE_RATE = 24_000
const BYTES_PER_SAMPLE = 2
/** Enough sound in hand that a short network hiccup is not heard. */
const HEAD_START_SECONDS = 0.15

/** Turns 16-bit little-endian bytes into samples; a byte cut off from its pair waits for the next chunk. */
export function createPcmDecoder() {
  let rest = new Uint8Array(0)
  return (chunk: Uint8Array): Float32Array<ArrayBuffer> => {
    const bytes = new Uint8Array(rest.length + chunk.length)
    bytes.set(rest)
    bytes.set(chunk, rest.length)
    const whole = bytes.length - (bytes.length % BYTES_PER_SAMPLE)
    rest = bytes.slice(whole)
    const view = new DataView(bytes.buffer, 0, whole)
    return Float32Array.from(
      { length: whole / BYTES_PER_SAMPLE },
      (_, i) => view.getInt16(i * BYTES_PER_SAMPLE, true) / 32_768,
    )
  }
}

interface PcmStreamOptions {
  /** Done this long before the last word ends. The rest is still heard. */
  overlapMs?: number | undefined
  onArrived?: (() => void) | undefined
  /** Nothing of it can be heard any more. */
  onSilent?: (() => void) | undefined
}

/** Plays speech while it is still arriving. Resolves true once the last word has been heard. */
export async function playPcmStream(
  ctx: AudioContext,
  output: AudioNode,
  body: ReadableStream<Uint8Array>,
  signal: AbortSignal,
  { overlapMs = 0, onArrived, onSilent }: PcmStreamOptions = {},
): Promise<boolean> {
  const decode = createPcmDecoder()
  const playing = new Set<AudioBufferSourceNode>()
  let endsAt = 0
  let last: Promise<unknown> = Promise.resolve()
  const hush = () => {
    for (const source of playing) source.stop()
  }
  signal.addEventListener('abort', hush, { once: true })
  const reader = body.getReader()
  try {
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      const samples = decode(part.value)
      if (signal.aborted) return false
      if (samples.length === 0) continue
      const buffer = ctx.createBuffer(1, samples.length, SAMPLE_RATE)
      buffer.copyToChannel(samples, 0)
      const source = ctx.createBufferSource()
      source.buffer = buffer
      source.connect(output)
      const startsAt = Math.max(endsAt, ctx.currentTime + (endsAt === 0 ? HEAD_START_SECONDS : 0))
      endsAt = startsAt + buffer.duration
      playing.add(source)
      last = new Promise((resolve) => {
        source.onended = () => {
          playing.delete(source)
          source.disconnect()
          resolve(undefined)
        }
      })
      source.start(startsAt)
    }
    if (signal.aborted) return false
    onArrived?.()
    const untilNext = overlapMs > 0 ? (endsAt - ctx.currentTime) * 1000 - overlapMs : Infinity
    await (untilNext < Infinity
      ? Promise.race([last, new Promise((resolve) => setTimeout(resolve, untilNext))])
      : last)
    return endsAt > 0 && !signal.aborted
  } finally {
    signal.removeEventListener('abort', hush)
    void last.then(onSilent)
  }
}
