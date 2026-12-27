/**
 * What phones and tablets ask of a page that makes sound. Safari keeps a sound engine asleep until the
 * screen is touched, allows only a few of them, and mutes them along with the ringer unless the page
 * says that it plays media.
 */
type AudioSession = { type: string }
// Disable browser AGC so silent pauses never boost nearby classmates' voices by +25 dB.
const SPOKEN = { echoCancellation: true, noiseSuppression: true, autoGainControl: false }

let engine: AudioContext | null = null
const listening = new Set<MediaStream>()

function soundAs(type: 'playback' | 'play-and-record') {
  const { audioSession } = navigator as Navigator & { audioSession?: AudioSession }
  if (audioSession) audioSession.type = type
}

/** The one sound engine that everything on the page shares. */
export function pageAudio(): AudioContext | null {
  try {
    const Engine =
      globalThis.AudioContext ??
      (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    engine ??= Engine ? new Engine() : null
    return engine
  } catch {
    return null
  }
}

/** Asleep, or taken over by a call: Safari has a state of its own for that. */
export const wake = (ctx: AudioContext | null) =>
  ctx && ctx.state !== 'running' && ctx.state !== 'closed'
    ? ctx.resume().catch(() => undefined)
    : undefined

export function wakeOnTouch() {
  soundAs('playback')
  const start = () => void wake(pageAudio())
  for (const touch of ['pointerdown', 'pointerup', 'touchend', 'keydown'])
    window.addEventListener(touch, start, { capture: true, passive: true })
  document.addEventListener('visibilitychange', () => void (engine && wake(engine)))
}

/** Safari records nothing while a page only plays. */
export async function openMicrophone(audio: MediaTrackConstraints = SPOKEN): Promise<MediaStream> {
  soundAs('play-and-record')
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio })
    listening.add(stream)
    return stream
  } catch (error) {
    if (listening.size === 0) soundAs('playback')
    throw error
  }
}

export function closeMicrophone(stream: MediaStream) {
  for (const track of stream.getTracks()) track.stop()
  listening.delete(stream)
  if (listening.size === 0) soundAs('playback')
}
