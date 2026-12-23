import type { SharedEpisode } from '@ep/contracts'
import { useEffect, useState } from 'react'
import { fetchSharedEpisode } from './savedEpisodes.ts'

export type LoadedEpisode =
  { status: 'loading' | 'missing' | 'failed' } | { status: 'ready'; episode: SharedEpisode }

/** Pass null when there is nothing to load. */
export function useSharedEpisode(slug: string | null): {
  loaded: LoadedEpisode
  retry: () => void
} {
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState<LoadedEpisode>({ status: 'loading' })

  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt is the retry trigger
  useEffect(() => {
    if (slug === null) return
    let active = true
    setLoaded({ status: 'loading' })
    fetchSharedEpisode(slug)
      .then((episode) => {
        if (active) setLoaded(episode ? { status: 'ready', episode } : { status: 'missing' })
      })
      .catch(() => {
        if (active) setLoaded({ status: 'failed' })
      })
    return () => {
      active = false
    }
  }, [slug, attempt])

  return { loaded, retry: () => setAttempt((count) => count + 1) }
}
