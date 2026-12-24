import { type CastPose, LibraryView, type NewPicture } from '@ep/contracts'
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

/** `key` stays the same for one new picture, so retrying never adds it twice. */
export async function addPicture(picture: NewPicture, key: string): Promise<string> {
  const response = await call('/pictures', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'X-Idempotency-Key': key },
    body: JSON.stringify(picture),
  })
  return z.object({ id: z.uuid() }).parse(await response.json()).id
}

export async function uploadPose(id: string, pose: CastPose, file: Blob): Promise<void> {
  const init = { method: 'PUT', headers: { 'content-type': file.type }, body: file }
  const response = await call(`/pictures/${id}/${pose}`, init, UPLOAD_TIMEOUT_MS)
  if (response.status === 409) throw new SaveRejected(409)
}

/** The stories that use it, when it has to be asked again. Nothing once it is gone. */
export async function removePicture(id: string, isSure: boolean): Promise<string[] | null> {
  const response = await call(`/pictures/${id}${isSure ? '?sure=1' : ''}`, { method: 'DELETE' })
  if (response.status !== 409) return null
  return z.object({ usedIn: z.array(z.string()) }).parse(await response.json()).usedIn
}

export type OwnLibrary = LibraryView | 'loading' | 'failed' | 'signed-out'

/** The pictures somebody brought themselves. */
export function useLibrary(isSignedIn: boolean) {
  const [state, setState] = useState<OwnLibrary>(isSignedIn ? 'loading' : 'signed-out')
  const refresh = useCallback(async () => {
    try {
      setState(LibraryView.parse(await (await call('')).json()))
    } catch {
      setState((known) => (typeof known === 'object' ? known : 'failed'))
    }
  }, [])
  useEffect(() => {
    if (isSignedIn) void refresh()
  }, [isSignedIn, refresh])
  return { state, refresh }
}
