import type { CatalogListResponse } from '@ep/contracts'
import { useEffect, useState } from 'react'
import { fetchCatalogList } from './catalogApi.ts'

/** Stays for the visit: the list only changes with a new release. */
let known: CatalogListResponse | null = null

export function useCatalog() {
  const [catalog, setCatalog] = useState(known)
  const [hasFailed, setHasFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt is the retry trigger
  useEffect(() => {
    if (known) return
    let active = true
    setHasFailed(false)
    fetchCatalogList().then(
      (loaded) => {
        known = loaded
        if (active) setCatalog(loaded)
      },
      () => active && setHasFailed(true),
    )
    return () => {
      active = false
    }
  }, [attempt])

  const waiting = hasFailed ? 'error' : 'loading'
  return {
    status: catalog ? ('ready' as const) : (waiting as 'error' | 'loading'),
    catalog,
    retry: () => setAttempt((count) => count + 1),
  }
}
