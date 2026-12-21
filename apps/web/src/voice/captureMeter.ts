export function createCaptureMeter(stream: MediaStream) {
  const ctx = typeof AudioContext === 'undefined' ? null : new AudioContext()
  if (!ctx) return null
  const input = ctx.createMediaStreamSource(stream)
  const analyser = ctx.createAnalyser()
  const samples = new Uint8Array(analyser.fftSize)
  input.connect(analyser)
  void ctx.resume().catch(() => undefined)

  return {
    read() {
      if (ctx.state !== 'running') return null
      analyser.getByteTimeDomainData(samples)
      let energy = 0
      for (const sample of samples) energy += ((sample - 128) / 128) ** 2
      return Math.round(Math.min(1, Math.sqrt(energy / samples.length) * 3) * 100)
    },
    close() {
      input.disconnect()
      void ctx.close().catch(() => undefined)
    },
  }
}
