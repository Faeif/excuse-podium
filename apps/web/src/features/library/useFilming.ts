import { ClipModels, type ClipOrder, clipName, type OwnClip } from '@ep/contracts'
import { useEffect, useRef, useState } from 'react'
import { type NoDrawing, placeOrder } from './useDrawing.ts'

const LIST_TIMEOUT_MS = 10_000
/** The server gives up on a clip before this. */
const FILM_TIMEOUT_MS = 270_000
/** Long enough for a few megabytes over a phone line. */
const LOAD_TIMEOUT_MS = 20_000

export function useClipModels() {
  const [models, setModels] = useState<ClipModels | 'loading' | 'closed'>('loading')
  useEffect(() => {
    const signal = AbortSignal.timeout(LIST_TIMEOUT_MS)
    fetch('/api/library/film', { credentials: 'include', signal })
      .then(async (response) => setModels(ClipModels.parse(await response.json())))
      .catch(() => setModels('closed'))
  }, [])
  return models
}

/** Films one clip at a time. */
export function useFilming(onFilmed: () => void) {
  const [stage, setStage] = useState<'asking' | 'filming' | NoDrawing>('asking')
  const [clip, setClip] = useState<OwnClip | null>(null)
  // The same order keeps its key, so asking again after a lost answer is not paid twice.
  const sent = useRef({ text: '', key: '' })
  const film = async (wanted: ClipOrder) => {
    const text = JSON.stringify(wanted)
    if (sent.current.text !== text) sent.current = { text, key: crypto.randomUUID() }
    setStage('filming')
    const result = await placeOrder('film', wanted, sent.current.key, FILM_TIMEOUT_MS)
    if (typeof result === 'string') return setStage(result)
    sent.current = { text: '', key: '' }
    setStage('asking')
    setClip({ id: result.id, name: wanted.name })
    onFilmed()
  }
  return { stage, clip, film }
}

export const clipUrl = (name: string) => `/api/${name.replace('.', 's/')}.mp4`
export const urlOfClip = ({ id }: OwnClip) => clipUrl(clipName(id))

/**
 * The whole clip, loaded before it plays so that it never stops halfway. Safari also refuses to
 * play straight from an address that cannot send parts of a file.
 */
export function useClipFile(url: string | null): string | 'loading' | 'gone' {
  const [file, setFile] = useState('loading')
  useEffect(() => {
    if (!url) return
    let made = ''
    const leave = new AbortController()
    const signal = AbortSignal.any([leave.signal, AbortSignal.timeout(LOAD_TIMEOUT_MS)])
    setFile('loading')
    fetch(url, { signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`clip answered ${response.status}`)
        const film = await response.blob()
        if (leave.signal.aborted) return
        made = URL.createObjectURL(film)
        setFile(made)
      })
      .catch(() => !leave.signal.aborted && setFile('gone'))
    return () => {
      leave.abort()
      if (made) URL.revokeObjectURL(made)
    }
  }, [url])
  return file
}
