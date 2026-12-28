import type { SoloBeat } from '@ep/contracts'
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { TextSpeed } from '../settings/preferencesStore.ts'

const LETTER_MS = 32
const SCALE: Record<TextSpeed, number> = { slow: 1.7, normal: 1, fast: 0.45, instant: 0 }
/** How long a storyteller breathes, in letters. */
const BREATHS: readonly [RegExp, number][] = [
  [/…|\.{2,}$/, 14],
  [/[.!?]$/, 9],
  [/[,;:—]$/, 5],
]
/** A voice takes 60 to 118 ms a letter; the words keep just ahead of it. */
const VOICED_LETTER_MS = 62
const REST_LETTER_MS = 28
const REST_AT_LEAST_MS = 1000

const letters = new Intl.Segmenter('th', { granularity: 'grapheme' })

/** Thai vowels and tone marks stay with their letter, so nothing appears half-written. */
export const splitLetters = (text: string) => [...letters.segment(text)].map((part) => part.segment)

/** When each letter comes up, in milliseconds from the start of the line. */
export function letterTimes(text: string, speed: TextSpeed, isVoiced = false): number[] {
  const letterMs = (isVoiced ? VOICED_LETTER_MS : LETTER_MS) * SCALE[speed]
  const parts = splitLetters(text)
  let at = 0
  return parts.map((letter, index) => {
    const time = at
    const isMidPause = letter === '.' && parts[index + 1] === '.'
    const said = parts.slice(Math.max(0, index - 1), index + 1).join('')
    const breath = isMidPause ? 0 : (BREATHS.find(([mark]) => mark.test(said))?.[1] ?? 0)
    at += letterMs * (1 + breath)
    return time
  })
}

const SHORTEST_LINE_MS = 3000

/** How long the stage has for a line, however fast somebody reads. */
export const lineLength = (line: Pick<SoloBeat, 'say' | 'stage'> | undefined, isVoiced: boolean) =>
  Math.max(
    SHORTEST_LINE_MS,
    line?.stage?.ms ?? 0,
    letterTimes(line?.say ?? '', 'normal', isVoiced).at(-1) ?? 0,
  )

/** How long a finished line stays up when nobody reads it aloud. */
export const restTime = (text: string) =>
  Math.max(REST_AT_LEAST_MS, splitLetters(text).length * REST_LETTER_MS)

/** Brings a line up letter by letter. `finish` shows the rest at once. */
export function useLineReveal(text: string, speed: TextSpeed, isVoiced: boolean) {
  const parts = useMemo(() => splitLetters(text), [text])
  const times = useMemo(() => letterTimes(text, speed, isVoiced), [text, speed, isVoiced])
  const [count, setCount] = useState(0)
  const isDone = speed === 'instant' || count >= times.length
  useEffect(() => {
    if (isDone) return
    const wait = (times[count] ?? 0) - (times[count - 1] ?? 0)
    const timer = setTimeout(() => setCount(count + 1), wait)
    return () => clearTimeout(timer)
  }, [times, count, isDone])
  const finish = useCallback(() => setCount(times.length), [times])
  return { shown: isDone ? text : parts.slice(0, count).join(''), isDone, finish }
}
