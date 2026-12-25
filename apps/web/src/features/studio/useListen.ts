import type { ListenRequest } from '@ep/contracts'
import { useCallback, useEffect, useRef, useState } from 'react'
import { HostAudioMixer } from '../../sfx/mixer.ts'
import type { VoiceRoom } from '../../sfx/voiceRoom.ts'
import { soloVoiceUrl } from '../solo/soloApi.ts'

const TIMEOUT_MS = 10_000

async function askForLine(request: ListenRequest): Promise<string> {
  const response = await fetch('/api/my-stories/listen', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!response.ok) throw new Error(`listen ${response.status}`)
  const { voice } = (await response.json()) as { voice: string }
  return voice
}

/** Reads a line out loud for its writer. `key` tells which of several is being heard. */
export function useListen() {
  const mixer = useRef<HostAudioMixer>(null)
  const [heard, setHeard] = useState<{ key: string; status: 'speaking' | 'failed' }>()
  useEffect(
    () => () => {
      mixer.current?.dispose()
      mixer.current = null
    },
    [],
  )
  const stop = useCallback(() => {
    mixer.current?.stopVoice()
    setHeard(undefined)
  }, [])
  const listen = useCallback(async (key: string, request: ListenRequest, room?: VoiceRoom) => {
    mixer.current ??= new HostAudioMixer()
    const { current } = mixer
    // Browsers only allow sound that starts with the tap itself.
    current.ensureUnlocked()
    current.setPhase('STORY')
    current.stopVoice()
    setHeard({ key, status: 'speaking' })
    const isHeard = await askForLine(request)
      .then((voice) => current.playVoiceStream(soloVoiceUrl(voice), { room }))
      .catch(() => false)
    setHeard((now) => {
      if (now?.key !== key) return now
      return isHeard ? undefined : { key, status: 'failed' }
    })
  }, [])
  return { heard, listen, stop }
}
