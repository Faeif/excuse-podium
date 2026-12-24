import { useReducedMotion } from 'motion/react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { usePreferences } from '../../features/settings/preferencesStore.ts'
import type { CrowdWords } from './perform.ts'

const STRENGTH = { full: 1, light: 0.45, off: 0 } as const

/** How much of the effects this person wants to see. 0 is none. */
export function useEffectStrength(): number {
  const isCalm = useReducedMotion()
  const { effects, reducedMotion } = usePreferences()
  return isCalm || reducedMotion ? 0 : STRENGTH[effects]
}

export function useCrowdWords(): CrowdWords {
  const { t } = useTranslation('solo')
  return useMemo(
    () => ({
      label: t('crowd.label'),
      laughs: t('crowd.laughs', { returnObjects: true }) as string[],
      comments: t('crowd.comments', { returnObjects: true }) as string[],
    }),
    [t],
  )
}
