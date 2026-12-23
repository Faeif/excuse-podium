import type { Locale } from '@ep/contracts'
import { useEffect, useRef, useState } from 'react'
import { type Dictation, startDictation } from './dictation.ts'

export type MicState =
  { status: 'off' | 'opening' | 'finishing' | 'failed' | 'silent' } | { status: 'on'; left: number }

export function useDictation(storyId: string, locale: Locale, onText: (heard: string) => void) {
  const [mic, setMic] = useState<MicState>({ status: 'off' })
  const running = useRef<Dictation | null>(null)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      running.current?.cancel()
    }
  }, [])

  const start = async () => {
    setMic({ status: 'opening' })
    try {
      const dictation = await startDictation(storyId, locale, onText)
      if (!mounted.current) return dictation.cancel()
      running.current = dictation
      setMic({ status: 'on', left: dictation.speakSeconds })
    } catch {
      if (mounted.current) setMic({ status: 'failed' })
    }
  }

  const stop = async () => {
    const dictation = running.current
    if (!dictation) return
    running.current = null
    setMic({ status: 'finishing' })
    const heard = await dictation.stop()
    if (!mounted.current) return
    if (heard) onText(heard)
    setMic({ status: heard ? 'off' : 'silent' })
  }
  const stopRef = useRef(stop)
  stopRef.current = stop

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
