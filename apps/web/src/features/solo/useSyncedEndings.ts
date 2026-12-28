import { StoryProgress } from '@ep/contracts'
import { useEffect, useState } from 'react'
import { useSession } from '../../lib/auth-client.ts'
import { addEndings } from './soloSave.ts'

const TIMEOUT_MS = 8_000

/** Brings the endings somebody found on another device to this one. */
export function useSyncedEndings(): void {
  const user = useSession().data?.user?.id
  const [, setSynced] = useState(0)
  useEffect(() => {
    if (!user) return
    const gone = new AbortController()
    fetch('/api/solo-progress', {
      signal: AbortSignal.any([gone.signal, AbortSignal.timeout(TIMEOUT_MS)]),
    })
      .then(async (response) => {
        if (!response.ok) return
        const { stories } = StoryProgress.parse(await response.json())
        const added = stories.filter(({ story, endings }) => addEndings(story, endings))
        if (added.length > 0) setSynced((count) => count + 1)
      })
      // Nothing is lost: what was found on this device is still here.
      .catch(() => undefined)
    return () => gone.abort()
  }, [user])
}
