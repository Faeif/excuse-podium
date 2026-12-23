import { useEffect, useState } from 'react'
import { getFeatureFlags } from './setup.ts'

/** False until the server says live talk is on. */
export function useLiveTalkEnabled(): boolean {
  const [enabled, setEnabled] = useState(false)
  useEffect(() => {
    let current = true
    getFeatureFlags().then(
      ({ liveMode }) => current && setEnabled(liveMode === 'on'),
      () => current && setEnabled(false),
    )
    return () => {
      current = false
    }
  }, [])
  return enabled
}
