import type { SharedEpisode } from '@ep/contracts'
import { normalizeLocale } from '@ep/i18n'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { fetchSharedEpisode } from './savedEpisodes.ts'

export type LoadedEpisode =
  { status: 'loading' | 'missing' | 'failed' } | { status: 'ready'; episode: SharedEpisode }

/** Pass null when there is nothing to load. */
export function useSharedEpisode(slug: string | null): {
  loaded: LoadedEpisode
  retry: () => void
} {
  const { i18n } = useTranslation()
  const locale = normalizeLocale(i18n.language)
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState<LoadedEpisode>({ status: 'loading' })

  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt is the retry trigger
  useEffect(() => {
    if (slug === null) return
    let active = true
    setLoaded({ status: 'loading' })
    fetchSharedEpisode(slug, locale)
      .then((episode) => {
        if (active) setLoaded(episode ? { status: 'ready', episode } : { status: 'missing' })
      })
      .catch(() => {
        if (active) setLoaded({ status: 'failed' })
      })
    return () => {
      active = false
    }
  }, [slug, locale, attempt])

  return { loaded, retry: () => setAttempt((count) => count + 1) }
}
