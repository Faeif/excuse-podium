import { DEFAULT_FEATURE_FLAGS, type PlayMode } from '@ep/contracts'
import { useEffect, useState } from 'react'
import { getFeatureFlags } from './setup.ts'

export function usePlayModes() {
  const [modes, setModes] = useState<PlayMode[]>([])
  const [configError, setConfigError] = useState(false)

  useEffect(() => {
    let current = true
    getFeatureFlags().then(
      ({ playModes }) => {
        if (current) setModes(playModes)
      },
      () => {
        if (!current) return
        setConfigError(true)
        setModes(DEFAULT_FEATURE_FLAGS.playModes)
      },
    )
    return () => {
      current = false
    }
  }, [])

  return { modes, configError }
}
