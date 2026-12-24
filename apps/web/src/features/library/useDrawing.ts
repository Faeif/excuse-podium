import {
  type CastPose,
  type ClipOrder,
  DrawModels,
  type DrawOrder,
  DrawResult,
  type OwnPicture,
  type PictureKind,
} from '@ep/contracts'
import { useEffect, useRef, useState } from 'react'
import { noteCoinsSpent } from '../../voice/useCoinWallet.ts'
import type { DrawDraft } from './references.ts'

const LIST_TIMEOUT_MS = 10_000
/** The server gives up on a drawing before this. */
const DRAW_TIMEOUT_MS = 200_000

export type NoDrawing = 'failed' | 'lost' | 'busy' | 'refused' | 'full' | 'no-coins' | 'closed'
type Stage = { at: 'asking' } | { at: 'drawing'; pose: CastPose } | { at: NoDrawing }

const WHY: Record<number, NoDrawing> = {
  402: 'no-coins',
  409: 'full',
  422: 'refused',
  429: 'busy',
  503: 'closed',
}

/** The id of what was made, or why there is none. Only `lost` may still end up in the library. */
export async function placeOrder(
  what: 'draw' | 'film',
  wanted: DrawOrder | ClipOrder,
  key: string,
  timeoutMs = DRAW_TIMEOUT_MS,
): Promise<{ id: string } | NoDrawing> {
  try {
    const response = await fetch(`/api/library/${what}`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json', 'X-Idempotency-Key': key },
      body: JSON.stringify(wanted),
      signal: AbortSignal.timeout(timeoutMs),
    })
    const body = await response.json()
    if (!response.ok)
      return body.error === 'INVALID_PHASE' ? 'busy' : (WHY[response.status] ?? 'failed')
    const result = DrawResult.parse(body)
    if ('id' in result) {
      noteCoinsSpent()
      return result
    }
    return result.error === 'CONTENT_REFUSED' ? 'refused' : 'failed'
  } catch {
    return 'lost'
  }
}

export function useDrawModels() {
  const [models, setModels] = useState<DrawModels | 'loading' | 'closed'>('loading')
  useEffect(() => {
    const signal = AbortSignal.timeout(LIST_TIMEOUT_MS)
    fetch('/api/library/draw', { credentials: 'include', signal })
      .then(async (response) => setModels(DrawModels.parse(await response.json())))
      .catch(() => setModels('closed'))
  }, [])
  return models
}

interface Drawn {
  id: string
  name: string
  poses: CastPose[]
}

/** Draws one picture after the other, and remembers the one that is being worked on. */
export function useDrawing(kind: PictureKind, from: OwnPicture | undefined, onDrawn: () => void) {
  const [stage, setStage] = useState<Stage>({ at: 'asking' })
  const [picture, setPicture] = useState<Drawn | null>(from ?? null)
  // The same order keeps its key, so asking again after a lost answer is not paid twice.
  const sent = useRef({ text: '', key: '' })
  const send = async (wanted: DrawOrder, pose: CastPose) => {
    const text = JSON.stringify(wanted)
    if (sent.current.text !== text) sent.current = { text, key: crypto.randomUUID() }
    setStage({ at: 'drawing', pose })
    const result = await placeOrder('draw', wanted, sent.current.key)
    if (typeof result === 'string') {
      setStage({ at: result })
      return null
    }
    sent.current = { text: '', key: '' }
    setStage({ at: 'asking' })
    onDrawn()
    return result.id
  }
  const drawNew = async (wanted: DrawDraft, model: string) => {
    const id = await send({ what: 'new', kind, ...wanted, model }, 'neutral')
    if (id) setPicture({ id, name: wanted.name, poses: ['neutral'] })
    return id !== null
  }
  const drawPoses = async (poses: readonly Exclude<CastPose, 'neutral'>[], model: string) => {
    if (!picture) return
    const done = [...picture.poses]
    for (const pose of poses) {
      if (!(await send({ what: 'pose', of: picture.id, pose, model }, pose))) return
      done.push(pose)
      setPicture({ ...picture, poses: [...done] })
    }
  }
  return { stage, picture, drawNew, drawPoses }
}
