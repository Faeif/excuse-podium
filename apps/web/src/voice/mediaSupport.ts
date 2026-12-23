export interface AudioMimeSupportChecker {
  isTypeSupported(mimeType: string): boolean
}

export const PREFERRED_AUDIO_MIMES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
  'audio/ogg',
  'audio/mp4',
] as const

export function supportsLiveSonioxContainer(mimeType: string): boolean {
  const norm = mimeType.toLowerCase().replace(/\s+/g, '')
  return norm.startsWith('audio/webm') || norm.startsWith('audio/ogg')
}

export function pickSupportedAudioMime(
  checker: AudioMimeSupportChecker | undefined = typeof MediaRecorder !== 'undefined'
    ? MediaRecorder
    : undefined,
): string | null {
  if (!checker || typeof checker.isTypeSupported !== 'function') return null
  for (const mime of PREFERRED_AUDIO_MIMES) {
    if (checker.isTypeSupported(mime)) return mime
  }
  return null
}

export function getAudioFileExtension(mimeType: string): string {
  const normalized = mimeType.toLowerCase().replace(/\s+/g, '')
  if (normalized.startsWith('audio/mp4')) return 'm4a'
  if (normalized.startsWith('audio/ogg')) return 'ogg'
  if (normalized.startsWith('audio/wav')) return 'wav'
  if (normalized.startsWith('audio/mpeg')) return 'mp3'
  return 'webm'
}

/** Settle the permission prompt early so it never eats into the 15 seconds on stage. */
export async function askForMicrophone(): Promise<void> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    for (const track of stream.getTracks()) track.stop()
  } catch {
    // The recorder asks again and offers typing when the microphone stays blocked.
  }
}
