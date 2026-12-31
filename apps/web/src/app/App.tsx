import { MotionConfig } from 'motion/react'
import { useEffect } from 'react'
import { VersionDriftToast } from '../components/VersionDriftToast.tsx'
import { usePreferences } from '../features/settings/preferencesStore.ts'
import { useSyncedEndings } from '../features/solo/useSyncedEndings.ts'
import { ErrorBoundary } from '../ui/ErrorBoundary.tsx'
import { AppRouter } from './router.tsx'

export function App() {
  const prefs = usePreferences()
  useSyncedEndings()

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.reducedMotion = prefs.reducedMotion ? 'true' : 'false'
    }
  }, [prefs.reducedMotion])

  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion={prefs.reducedMotion ? 'always' : 'user'}>
        <AppRouter />
        <VersionDriftToast />
      </MotionConfig>
    </ErrorBoundary>
  )
}
