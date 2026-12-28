import type { Locale } from '@ep/contracts'
import { closeMicrophone, openMicrophone } from '../../sfx/speakers.ts'
import { pickSupportedAudioMime, supportsLiveSonioxContainer } from '../../voice/mediaSupport.ts'
import { SonioxRealtimeClient } from '../../voice/sonioxClient.ts'
import { openSoloMic, type PlayedStory } from './soloApi.ts'

const CHUNK_MS = 250

export interface Dictation {
  speakSeconds: number
  /** Silence this long after a word means the player is done. */
  pauseMs: number
  /** Resolves with everything that was heard, once the last words are in. */
  stop: () => Promise<string>
  cancel: () => void
}

export function canDictate(): boolean {
  const mime = pickSupportedAudioMime()
  return Boolean(mime && supportsLiveSonioxContainer(mime) && navigator.mediaDevices?.getUserMedia)
}

export async function startDictation(
  story: PlayedStory,
  locale: Locale,
  onText: (heard: string) => void,
): Promise<Dictation> {
  const stream = await openMicrophone()
  let client: SonioxRealtimeClient | undefined
  const release = () => {
    closeMicrophone(stream)
    client?.close()
  }
  try {
    const { stt, speakSeconds, pauseMs } = await openSoloMic(story, locale)
    const live = new SonioxRealtimeClient(stt, { onUpdate: ({ fullText }) => onText(fullText) })
    client = live
    await live.connect()
    const recorder = new MediaRecorder(stream, { mimeType: pickSupportedAudioMime() ?? undefined })
    recorder.ondataavailable = ({ data }) => {
      if (data.size > 0) live.sendAudioChunk(data)
    }
    recorder.start(CHUNK_MS)
    return {
      speakSeconds,
      pauseMs,
      cancel: release,
      stop: async () => {
        if (recorder.state !== 'inactive') {
          await new Promise((resolve) => {
            recorder.onstop = resolve
            recorder.stop()
          })
        }
        const { fullText } = await live.finishAndFlush()
        release()
        return fullText
      },
    }
  } catch (error) {
    release()
    throw error
  }
}
