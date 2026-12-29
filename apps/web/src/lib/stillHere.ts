const BEAT_MS = 25_000
const TIMEOUT_MS = 5_000

/** Tells the room every 25 seconds while visible that this page is still open; returns how to stop. */
export function keepSayingHere(roomUrl: string, streamId: string, token?: string | null) {
  const beat = () =>
    void fetch(`${roomUrl}/here`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'content-type': 'application/json',
        ...(token && { authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify({ streamId }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    }).catch(() => undefined)
  // A phone that was locked says so at once, not at the next beat; hidden tabs pause heartbeat burn.
  const onShow = () => document.visibilityState === 'visible' && beat()
  beat()
  const timer = setInterval(() => {
    if (document.visibilityState === 'visible') beat()
  }, BEAT_MS)
  document.addEventListener('visibilitychange', onShow)
  return () => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', onShow)
  }
}
