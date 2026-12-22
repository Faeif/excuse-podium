import { DEFAULT_FEATURE_FLAGS, type PlayMode } from '@ep/contracts'
import { useEffect, useState } from 'react'
import { getPlayModes } from './setup.ts'

export function usePlayModes() {
  const [modes, setModes] = useState<PlayMode[]>([])
  const [configError, setConfigError] = useState(false)

  useEffect(() => {
    let current = true
    getPlayModes().then(
      (list) => {
        if (current) setModes(list)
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
