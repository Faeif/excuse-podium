import type { TurnResponse } from '@ep/contracts'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Director, type DirectorState } from '../../lib/director.ts'
import type { FakeDisplayPhase } from '../../lib/fakeRoom.ts'
import { HostAudioMixer } from '../../sfx/mixer.ts'
import { isMuted } from '../../sfx/sfx.ts'
import { usePreferences } from '../settings/preferencesStore.ts'

/** Long enough to read a 15-second excuse from the back of the room. */
const EXCUSE_READING_MS = 3_000

/** Turns what happens in a room into moments on stage, one after another. */
export function useDirector(roomCode: string) {
  const [cues, setCues] = useState<DirectorState>({ serial: null, parallel: [] })
  const director = useMemo(() => new Director(setCues), [])
  useEffect(() => {
    director.reset(roomCode)
  }, [director, roomCode])
  const onEvent = useCallback(
    (event: Parameters<Director['accept']>[0]) => director.accept(event),
    [director],
  )
  const onSerialComplete = useCallback(() => {
    if (cues.serial) director.finishSerial(cues.serial.event.seq)
  }, [cues.serial, director])

  return { cues, director, onEvent, onSerialComplete }
}
export type RoomDirector = ReturnType<typeof useDirector>

export type RoomShowInput = {
  /** Off where another screen in the room already shows the stage. */
  isOn?: boolean
  fakeMode: boolean
  activePhase: FakeDisplayPhase
  isRecording: boolean
  isTelling: boolean
  turnResult: TurnResponse | null | undefined
  cues: DirectorState
  /** Where this device may fetch what a character says; null when it may not. */
  voiceUrl: (filename: string) => Promise<string | null>
}

/** The sound of the stage, and how long an excuse stays up before its verdict. */
export function useRoomShow({
  isOn = true,
  fakeMode,
  activePhase,
  isRecording: recording,
  isTelling,
  turnResult,
  cues,
  voiceUrl,
}: RoomShowInput) {
  const [mixer] = useState(() => new HostAudioMixer())
  const prefs = usePreferences()
  const [audioEnabled, setAudioEnabled] = useState(false)
  const [audioMuted, setAudioMuted] = useState(() => isMuted())
  useEffect(() => {
    mixer.setVolumes({
      voice: prefs.voiceVolume,
      sfx: prefs.sfxVolume,
      music: prefs.musicVolume,
    })
    mixer.setClarityOptions({ autoDuckOnVoice: prefs.autoDuckOnVoice })
  }, [mixer, prefs.autoDuckOnVoice, prefs.musicVolume, prefs.sfxVolume, prefs.voiceVolume])
  const [shownTurnId, setShownTurnId] = useState<string | null>(null)
  const [activeJudgeIdx, setActiveJudgeIdx] = useState(0)
  const [liveCastSpeaking, setLiveCastSpeaking] = useState(false)
  const [replayNonce, setReplayNonce] = useState(0)
  const playedCueRef = useRef<string | null>(null)
  const prefetchedUrlsRef = useRef<Map<string, Promise<string | null>>>(new Map())
  const getVoiceRmsLevel = useCallback(() => mixer.getVoiceRmsLevel(), [mixer])

  const judgedTurnId =
    isOn && activePhase === 'SHOWTIME' && !recording ? turnResult?.turnId : undefined
  const verdictShown = judgedTurnId !== undefined && shownTurnId === judgedTurnId
  useEffect(() => {
    setActiveJudgeIdx(0)
    playedCueRef.current = null
    prefetchedUrlsRef.current.clear()
    if (!judgedTurnId) return
    const timer = setTimeout(() => setShownTurnId(judgedTurnId), EXCUSE_READING_MS)
    return () => clearTimeout(timer)
  }, [judgedTurnId])

  // Prefetch signed TTS URLs for all judges as soon as the turn result arrives so Judge 2 & 3 start with 0ms gap.
  useEffect(() => {
    if (fakeMode || !turnResult) return
    const keys = [
      ...turnResult.replies.map((r) => r.ttsAudioKey ?? null),
      turnResult.leadTtsAudioKey ?? null,
    ].filter((k): k is string => Boolean(k))
    for (const key of keys) {
      const filename = key.split('/').at(-1)
      if (!filename || prefetchedUrlsRef.current.has(filename)) continue
      prefetchedUrlsRef.current.set(
        filename,
        voiceUrl(filename).catch(() => null),
      )
    }
  }, [fakeMode, turnResult, voiceUrl])

  useEffect(() => {
    if (fakeMode || !audioEnabled || audioMuted || !verdictShown || !turnResult) {
      return
    }
    const activeReply = turnResult.replies[activeJudgeIdx]
    const audioKey =
      activeReply?.ttsAudioKey ?? (activeJudgeIdx === 0 ? turnResult.leadTtsAudioKey : null)
    if (!audioKey) return
    const playKey = `${turnResult.turnId}:${activeJudgeIdx}:${replayNonce}`
    if (playedCueRef.current === playKey) return
    playedCueRef.current = playKey
    const filename = audioKey.split('/').at(-1)
    if (!filename) return
    let cancelled = false
    setLiveCastSpeaking(true)
    const pendingUrl = prefetchedUrlsRef.current.get(filename) ?? voiceUrl(filename)
    void pendingUrl
      .then((url) => (url && !cancelled ? mixer.playVoiceUrl(url) : false))
      .catch(() => false)
      .finally(() => {
        if (!cancelled) setLiveCastSpeaking(false)
      })
    return () => {
      cancelled = true
      mixer.stopVoice()
      setLiveCastSpeaking(false)
    }
  }, [
    audioEnabled,
    audioMuted,
    fakeMode,
    mixer,
    verdictShown,
    turnResult,
    activeJudgeIdx,
    replayNonce,
    voiceUrl,
  ])

  const scoreHeld = cues.serial?.kind === 'score' && judgedTurnId !== undefined && !verdictShown
  const heardSerial = useRef<number | null>(null)
  const heardParallel = useRef(new Set<number>())
  useLayoutEffect(() => {
    // The story brings music of its own.
    if (isTelling) mixer.setPhase('STORY')
    else mixer.setPhase(recording ? 'RECORD' : activePhase === 'LIVE' ? 'SHOWTIME' : activePhase)
  }, [activePhase, isTelling, mixer, recording])
  useEffect(() => {
    if (fakeMode || !isOn) return
    const initialMuted = isMuted()
    mixer.setMuted(initialMuted)
    setAudioMuted(initialMuted)
    // Browsers keep sound locked until the host has clicked; opening the room usually counts.
    const turnSoundOn = () => {
      if (!isMuted()) setAudioEnabled(mixer.enablePhaseMusic())
    }
    if (navigator.userActivation?.hasBeenActive) turnSoundOn()
    window.addEventListener('click', turnSoundOn, { once: true })
    return () => {
      window.removeEventListener('click', turnSoundOn)
      mixer.dispose()
    }
  }, [fakeMode, isOn, mixer])
  useEffect(() => {
    if (!audioEnabled || fakeMode) return
    const seq = scoreHeld ? null : (cues.serial?.event.seq ?? null)
    if (seq !== null && seq !== heardSerial.current) {
      mixer.playSfx(cues.serial?.kind === 'score' ? 'sting' : 'whoosh')
    }
    heardSerial.current = seq
    for (const cue of cues.parallel) {
      if (!heardParallel.current.has(cue.event.seq) && cue.kind === 'card') mixer.playSfx('whoosh')
    }
    heardParallel.current = new Set(cues.parallel.map((cue) => cue.event.seq))
  }, [audioEnabled, cues, fakeMode, mixer, scoreHeld])

  const toggleSound = () => {
    if (audioEnabled) {
      setAudioMuted(mixer.toggleMute())
      return
    }
    mixer.setMuted(false)
    setAudioMuted(false)
    setAudioEnabled(mixer.enablePhaseMusic())
  }

  const replay = () => {
    playedCueRef.current = null
    setReplayNonce((n) => n + 1)
  }
  const unlock = () => {
    mixer.setMuted(false)
    setAudioMuted(false)
    setAudioEnabled(mixer.enablePhaseMusic())
  }
  const toggleMute = () => setAudioMuted(mixer.toggleMute())

  return {
    verdictShown,
    scoreHeld,
    liveCastSpeaking,
    setActiveJudgeIdx,
    getVoiceRmsLevel,
    replay,
    sound: {
      isOn: audioEnabled && !audioMuted,
      isMuted: audioMuted,
      toggle: toggleSound,
      toggleMute,
      unlock,
    },
  }
}
export type RoomShowState = ReturnType<typeof useRoomShow>
