import type { SoloBeat } from '@ep/contracts'
import { useCallback, useEffect, useRef, useState } from 'react'
import { HostAudioMixer } from '../../sfx/mixer.ts'
import { isMuted } from '../../sfx/sfx.ts'
import type { VoiceRoom } from '../../sfx/voiceRoom.ts'
import { usePreferences } from '../settings/preferencesStore.ts'
import { createLineHolder } from './heldLine.ts'

interface HowHeard {
  room: VoiceRoom | undefined
  /** Where the speaker stands, from -1 to 1. */
  pan: number
  /** How long before its end the next line may start. */
  overlapMs: number
  /** What will be heard after this line, to have it ready. */
  upNext: string | undefined
  /** External mute lock (e.g., Studio preview audio mute toggle). */
  forceMuted?: boolean | undefined
}

/** Answers that come at once need no thinking. */
const THINK_AFTER_MS = 350

/** Reads each line out loud as it comes up, and says when it has been heard to the end. */
export function useSoloVoice(beat: SoloBeat | undefined, how: HowHeard) {
  const [mixer] = useState(() => new HostAudioMixer())
  const [holder] = useState(createLineHolder)
  const [localSoundOn, setLocalSoundOn] = useState(() => !isMuted())
  const soundOn = how.forceMuted ? false : localSoundOn
  const [finished, setFinished] = useState<{ beat: SoloBeat; heardAll: boolean }>()
  const isVoiced = soundOn && beat?.voice !== undefined
  const isSpeaking = isVoiced && finished?.beat !== beat
  const isHeard = finished?.beat === beat && finished?.heardAll === true
  const latest = useRef(how)
  const thinking = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => {
    latest.current = how
  })

  useEffect(() => {
    if (how.forceMuted) {
      mixer.setMuted(true)
      mixer.stopVoice()
    } else {
      mixer.setMuted(!localSoundOn)
    }
  }, [how.forceMuted, localSoundOn, mixer])

  const {
    voiceVolume: loud,
    sfxVolume: sfx,
    musicVolume: music,
    autoDuckOnVoice,
  } = usePreferences()
  useEffect(() => {
    mixer.setVolumes({ voice: loud, sfx, music })
    mixer.setClarityOptions({ autoDuckOnVoice })
  }, [mixer, loud, sfx, music, autoDuckOnVoice])

  useEffect(() => {
    mixer.setMuted(isMuted())
    mixer.setPhase('STORY')
    return () => {
      clearTimeout(thinking.current)
      holder.drop()
      mixer.dispose()
    }
  }, [mixer, holder])

  useEffect(() => {
    if (!beat || !soundOn) return
    clearTimeout(thinking.current)
    const { room, pan, overlapMs, upNext } = latest.current
    const getReady = () => {
      if (upNext) holder.fetchAhead(upNext)
    }
    if (!beat.voice) {
      mixer.stopVoice()
      return getReady()
    }
    let current = true
    const heard = mixer.playVoiceStream(holder.take(beat.voice), {
      room,
      pan,
      overlapMs,
      onArrived: () => current && getReady(),
    })
    void heard.then((heardAll) => {
      if (current) setFinished({ beat, heardAll })
    })
    return () => {
      current = false
      mixer.stopVoice()
    }
  }, [beat, mixer, holder, soundOn])

  /** The listener mumbles while making up their mind. */
  const think = useCallback(
    (voice: string | undefined) => {
      if (!voice || !soundOn) return
      thinking.current = setTimeout(() => {
        const { room, pan } = latest.current
        void mixer.playVoiceStream(holder.take(voice), { room, pan })
      }, THINK_AFTER_MS)
    },
    [mixer, holder, soundOn],
  )
  const toggleSound = () => setLocalSoundOn(!mixer.toggleMute())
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
    think,
    setListening,
  }
}
