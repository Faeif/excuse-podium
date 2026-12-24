import { Connections } from '@ep/contracts'
import { useCallback, useEffect, useState } from 'react'

const REQUEST_TIMEOUT_MS = 8_000
const PATH = '/api/connections'
/** An app that was just allowed in, or starts to work, shows up by itself. */
const LOOK_AGAIN_MS = 6_000

async function request(path: string, method = 'GET'): Promise<Response> {
  const response = await fetch(path, {
    method,
    credentials: 'include',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (!response.ok) throw new Error(`connections ${response.status}`)
  return response
}

export const disconnectApp = (id: string) =>
  request(`${PATH}/${encodeURIComponent(id)}`, 'DELETE').then(() => undefined)

/** People connect an app somewhere else, so coming back to this page looks again. */
export function useConnections(isSignedIn: boolean) {
  const [state, setState] = useState<Connections | 'loading' | 'failed'>('loading')
  const refresh = useCallback(async () => {
    try {
      setState(Connections.parse(await (await request(PATH)).json()))
    } catch {
      setState((known) => (typeof known === 'object' ? known : 'failed'))
    }
  }, [])
  useEffect(() => {
    if (!isSignedIn) return
    void refresh()
    const look = () => document.visibilityState === 'visible' && void refresh()
    document.addEventListener('visibilitychange', look)
    window.addEventListener('focus', look)
    const again = setInterval(look, LOOK_AGAIN_MS)
    return () => {
      document.removeEventListener('visibilitychange', look)
      window.removeEventListener('focus', look)
      clearInterval(again)
    }
  }, [isSignedIn, refresh])
  return { state, refresh }
}
