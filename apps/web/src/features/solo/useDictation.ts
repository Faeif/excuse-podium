import type { Locale } from '@ep/contracts'
import { useEffect, useRef, useState } from 'react'
import { type Dictation, startDictation } from './dictation.ts'
import type { PlayedStory } from './soloApi.ts'

export type MicState =
  { status: 'off' | 'opening' | 'finishing' | 'failed' | 'silent' } | { status: 'on'; left: number }

interface Listener {
  onText: (heard: string) => void
  /** Everything the player said, once they stop talking, tap stop or run out of time. */
  onDone: (heard: string) => void
}

export function useDictation(story: PlayedStory, locale: Locale, listener: Listener) {
  const [mic, setMic] = useState<MicState>({ status: 'off' })
  const running = useRef<Dictation | null>(null)
  const pause = useRef<ReturnType<typeof setTimeout>>(undefined)
  const mounted = useRef(true)
  const latest = useRef(listener)
  latest.current = listener

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      clearTimeout(pause.current)
      running.current?.cancel()
    }
  }, [])

  const stop = async () => {
    const dictation = running.current
    if (!dictation) return
    running.current = null
    clearTimeout(pause.current)
    setMic({ status: 'finishing' })
    const heard = await dictation.stop()
    if (!mounted.current) return
    setMic({ status: heard ? 'off' : 'silent' })
    if (heard) latest.current.onDone(heard)
  }
  const stopRef = useRef(stop)
  stopRef.current = stop

  const start = async () => {
    setMic({ status: 'opening' })
    let said = ''
    const hear = (heard: string) => {
      if (heard === said) return
      said = heard
      latest.current.onText(heard)
      clearTimeout(pause.current)
      pause.current = setTimeout(() => void stopRef.current(), running.current?.pauseMs)
    }
    try {
      const dictation = await startDictation(story, locale, hear)
      if (!mounted.current) return dictation.cancel()
      running.current = dictation
      setMic({ status: 'on', left: dictation.speakSeconds })
    } catch {
      if (mounted.current) setMic({ status: 'failed' })
    }
  }

  const left = mic.status === 'on' ? mic.left : null
  useEffect(() => {
    if (left === null) return
    if (left === 0) {
      void stopRef.current()
      return
    }
    const timer = setTimeout(() => setMic({ status: 'on', left: left - 1 }), 1000)
    return () => clearTimeout(timer)
  }, [left])

  return { mic, start, stop }
}
