import {
  type CastPose,
  LibraryView,
  type NewEffect,
  type NewMove,
  type NewPicture,
} from '@ep/contracts'
import { useCallback, useEffect, useState } from 'react'
import { z } from 'zod'
import { SaveRejected } from '../create/savedEpisodes.ts'

const REQUEST_TIMEOUT_MS = 10_000
/** A picture has to get there over a slow phone line, and is then drawn anew in every size. */
const UPLOAD_TIMEOUT_MS = 60_000

async function call(path: string, init: RequestInit = {}, timeoutMs = REQUEST_TIMEOUT_MS) {
  const response = await fetch(`/api/library${path}`, {
    ...init,
    credentials: 'include',
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!response.ok && response.status !== 409) throw new SaveRejected(response.status)
  return response
}

async function add(
  path: string,
  item: NewPicture | NewMove | NewEffect,
  key: string,
): Promise<string> {
  const response = await call(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'X-Idempotency-Key': key },
    body: JSON.stringify(item),
  })
  if (response.status === 409) throw new SaveRejected(409)
  return z.object({ id: z.uuid() }).parse(await response.json()).id
}

/** `key` stays the same for one new item, so retrying never adds it twice. */
export const addPicture = (picture: NewPicture, key: string) => add('/pictures', picture, key)
export const addMove = (move: NewMove, key: string) => add('/moves', move, key)
export const addEffect = (effect: NewEffect, key: string) => add('/effects', effect, key)
export const removeKeptEffect = (id: string) => call(`/effects/${id}`, { method: 'DELETE' })
export const removeMove = (id: string) => call(`/moves/${id}`, { method: 'DELETE' })

export async function uploadPose(id: string, pose: CastPose, file: Blob): Promise<void> {
  const init = { method: 'PUT', headers: { 'content-type': file.type }, body: file }
  const response = await call(`/pictures/${id}/${pose}`, init, UPLOAD_TIMEOUT_MS)
  if (response.status === 409) throw new SaveRejected(409)
}

export async function setStyle(id: string, isStyle: boolean): Promise<void> {
  const response = await call(`/pictures/${id}/style`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ isStyle }),
  })
  if (response.status === 409) throw new SaveRejected(409)
}

/** The stories that use it, when it has to be asked again. Nothing once it is gone. */
export async function removePicture(
  id: string,
  isSure: boolean,
  shelf: 'pictures' | 'clips' = 'pictures',
): Promise<string[] | null> {
  const response = await call(`/${shelf}/${id}${isSure ? '?sure=1' : ''}`, { method: 'DELETE' })
  if (response.status !== 409) return null
  return z.object({ usedIn: z.array(z.string()) }).parse(await response.json()).usedIn
}

export type OwnLibrary = LibraryView | 'loading' | 'failed' | 'signed-out'

const NOTHING: LibraryView = {
  pictures: [],
  moves: [],
  effects: [],
  clips: [],
  used: 0,
  limit: 0,
  styles: 0,
}
/** What there is to use right now. */
export const ownIn = (library: OwnLibrary) => (typeof library === 'object' ? library : NOTHING)

/** The pictures somebody brought themselves. `undefined`: not known yet who this is. */
export function useLibrary(isSignedIn: boolean | undefined) {
  const [state, setState] = useState<OwnLibrary>(isSignedIn === false ? 'signed-out' : 'loading')
  const refresh = useCallback(async () => {
    try {
      setState(LibraryView.parse(await (await call('')).json()))
    } catch {
      setState((known) => (typeof known === 'object' ? known : 'failed'))
    }
  }, [])
  useEffect(() => {
    if (isSignedIn) void refresh()
    else if (isSignedIn === false) setState('signed-out')
  }, [isSignedIn, refresh])
  return { state, refresh }
}
