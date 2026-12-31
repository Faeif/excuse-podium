import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'wouter'

/** Quietly checks /healthz buildId on navigation and offers a 1-tap reload when a newer deploy is live. */
export function VersionDriftToast() {
  const { t } = useTranslation()
  const [location] = useLocation()
  const [initialBuild, setInitialBuild] = useState<string | null>(null)
  const [stale, setStale] = useState(false)

  // biome-ignore lint/correctness/useExhaustiveDependencies: re-check build version on route navigation
  useEffect(() => {
    if (stale) return
    let active = true
    fetch('/api/healthz', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { buildId?: string } | null) => {
        if (!active || !data?.buildId || data.buildId === 'dev') return
        setInitialBuild((prev) => {
          if (prev === null) return data.buildId ?? null
          if (prev !== data.buildId) setStale(true)
          return prev
        })
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [location, stale])

  if (!stale || !initialBuild) return null

  return (
    <div
      role="status"
      className="fixed bottom-20 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-pill border-2 border-marquee bg-ink px-4 py-2 shadow-stage"
    >
      <span className="font-display text-caption font-bold text-cream">
        {t('pages.explore.versionDrift')}
      </span>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="cursor-pointer rounded-pill bg-marquee px-3 py-1 font-display text-caption font-black text-ink hover:opacity-90"
      >
        {t('pages.explore.versionReload')}
      </button>
    </div>
  )
}
