import type { SoloBeat } from '@ep/contracts'
import { useCallback, useEffect, useRef, useState } from 'react'
import { HostAudioMixer } from '../../sfx/mixer.ts'
import { isMuted } from '../../sfx/sfx.ts'
import { soloVoiceUrl } from './soloApi.ts'

/** Reads each line out loud as it comes up, and says when it has been heard to the end. */
export function useSoloVoice(beat: SoloBeat | undefined, onHeard: () => void) {
  const [mixer] = useState(() => new HostAudioMixer())
  const [soundOn, setSoundOn] = useState(() => !isMuted())
  const [finished, setFinished] = useState<SoloBeat>()
  const isSpeaking = soundOn && beat?.voice !== undefined && finished !== beat
  const heard = useRef(onHeard)
  heard.current = onHeard

  useEffect(() => {
    mixer.setPhase('SHOWTIME')
    return () => mixer.dispose()
  }, [mixer])

  useEffect(() => {
    if (!beat?.voice || !soundOn) return
    let current = true
    void mixer.playVoiceStream(soloVoiceUrl(beat.voice)).then((heardAll) => {
      if (!current) return
      setFinished(beat)
      if (heardAll) heard.current()
    })
    return () => {
      current = false
      mixer.stopVoice()
    }
  }, [beat, mixer, soundOn])

  const toggleSound = () => setSoundOn(!mixer.toggleMute())
  const getVoiceRmsLevel = useCallback(() => mixer.getVoiceRmsLevel(), [mixer])
  const hush = useCallback(() => mixer.stopVoice(), [mixer])
  return { soundOn, toggleSound, isSpeaking, getVoiceRmsLevel, hush }
}
