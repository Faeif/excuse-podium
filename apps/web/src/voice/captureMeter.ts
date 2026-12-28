type AudioContextConstructor = typeof AudioContext

function resolveAudioContextCtor(): AudioContextConstructor | null {
  if (typeof AudioContext !== 'undefined') return AudioContext
  const webkit = (globalThis as { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext
  return webkit ?? null
}

export function createCaptureMeter(stream: MediaStream) {
  const Ctor = resolveAudioContextCtor()
  if (!Ctor) return null

  let ctx: AudioContext | null = null
  try {
    ctx = new Ctor()
    const input = ctx.createMediaStreamSource(stream)
    const analyser = ctx.createAnalyser()
    const samples = new Uint8Array(analyser.fftSize)
    input.connect(analyser)
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined)
    }

    const activeCtx = ctx
    return {
      read() {
        if (activeCtx.state !== 'running') return null
        analyser.getByteTimeDomainData(samples)
        let energy = 0
        for (const sample of samples) energy += ((sample - 128) / 128) ** 2
        return Math.round(Math.min(1, Math.sqrt(energy / samples.length) * 3) * 100)
      },
      close() {
        try {
          input.disconnect()
        } catch {
          // Ignore already disconnected node
        }
        void activeCtx.close().catch(() => undefined)
      },
    }
  } catch {
    if (ctx) void ctx.close().catch(() => undefined)
    return null
  }
}
