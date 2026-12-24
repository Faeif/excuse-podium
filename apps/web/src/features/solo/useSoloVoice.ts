import type { SoloBeat } from '@ep/contracts'
import { useCallback, useEffect, useState } from 'react'
import { HostAudioMixer } from '../../sfx/mixer.ts'
import { isMuted } from '../../sfx/sfx.ts'
import { soloVoiceUrl } from './soloApi.ts'

/** Reads each line out loud as it comes up, and says when it has been heard to the end. */
export function useSoloVoice(beat: SoloBeat | undefined) {
  const [mixer] = useState(() => new HostAudioMixer())
  const [soundOn, setSoundOn] = useState(() => !isMuted())
  const [finished, setFinished] = useState<{ beat: SoloBeat; heardAll: boolean }>()
  const isVoiced = soundOn && beat?.voice !== undefined
  const isSpeaking = isVoiced && finished?.beat !== beat
  const isHeard = finished?.beat === beat && finished?.heardAll === true

  useEffect(() => {
    mixer.setMuted(isMuted())
    mixer.setPhase('STORY')
    return () => mixer.dispose()
  }, [mixer])

  useEffect(() => {
    if (!beat?.voice || !soundOn) return
    let current = true
    void mixer.playVoiceStream(soloVoiceUrl(beat.voice)).then((heardAll) => {
      if (current) setFinished({ beat, heardAll })
    })
    return () => {
      current = false
      mixer.stopVoice()
    }
  }, [beat, mixer, soundOn])

  const toggleSound = () => setSoundOn(!mixer.toggleMute())
  const getVoiceRmsLevel = useCallback(() => mixer.getVoiceRmsLevel(), [mixer])
  const hush = useCallback(() => mixer.stopVoice(), [mixer])
  const setListening = useCallback(
    (listening: boolean) => mixer.setPhase(listening ? 'RECORD' : 'STORY'),
    [mixer],
  )
  return {
    mixer,
    soundOn,
    toggleSound,
    isVoiced,
    isSpeaking,
    isHeard,
    getVoiceRmsLevel,
    hush,
    setListening,
  }
}
