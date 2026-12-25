import { type Dispatch, type SetStateAction, useEffect, useState } from 'react'

/** What a request brought. Extras of a page stay away when they do not come, so nothing is said. */
export function useLoaded<T>(
  load: () => Promise<T>,
  key: string | null,
): [T | 'failed' | null, Dispatch<SetStateAction<T | 'failed' | null>>] {
  const [loaded, setLoaded] = useState<T | 'failed' | null>(null)
  // biome-ignore lint/correctness/useExhaustiveDependencies: the key says what is asked for
  useEffect(() => {
    let current = true
    setLoaded(null)
    if (key === null) return
    load().then(
      (found) => current && setLoaded(found as T),
      () => current && setLoaded('failed'),
    )
    return () => {
      current = false
    }
  }, [key])
  return [loaded, setLoaded]
}
