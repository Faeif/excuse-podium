import type { AttributionTouch } from '@ep/contracts'

const UTM_KEY = 'ep.attribution.firstTouch'
const CONSENT_KEY = 'ep.analytics.optIn'

/**
 * Cookie-free, PDPA/GDPR-safe attribution & analytics helper.
 * Captures UTM / creator ref strictly in sessionStorage at landing and blocks
 * all third-party ad/analytics SDKs until analytics_opt_in is explicitly granted.
 */
export function captureFirstTouchAttribution(): AttributionTouch | null {
  if (typeof window === 'undefined') return null
  try {
    const existing = window.sessionStorage.getItem(UTM_KEY)
    if (existing) return JSON.parse(existing) as AttributionTouch
    const params = new URLSearchParams(window.location.search)
    const utmSource = params.get('utm_source')?.slice(0, 64)
    const utmMedium = params.get('utm_medium')?.slice(0, 64)
    const utmCampaign = params.get('utm_campaign')?.slice(0, 96)
    const utmContent = params.get('utm_content')?.slice(0, 96)
    const ref = params.get('ref')?.slice(0, 64)
    const touch: AttributionTouch = {
      ...(utmSource && { utmSource }),
      ...(utmMedium && { utmMedium }),
      ...(utmCampaign && { utmCampaign }),
      ...(utmContent && { utmContent }),
      ...(ref && { ref }),
      landingPath: window.location.pathname.slice(0, 180),
      capturedAt: new Date().toISOString(),
    }
    window.sessionStorage.setItem(UTM_KEY, JSON.stringify(touch))
    return touch
  } catch {
    return null
  }
}

export function readFirstTouchAttribution(): AttributionTouch | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.sessionStorage.getItem(UTM_KEY)
    return raw ? (JSON.parse(raw) as AttributionTouch) : null
  } catch {
    return null
  }
}

export function setAnalyticsOptIn(enabled: boolean): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(CONSENT_KEY, enabled ? '1' : '0')
  } catch {
    // ignore storage limits
  }
}

export function hasAnalyticsOptIn(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(CONSENT_KEY) === '1'
  } catch {
    return false
  }
}

export function trackConsentAwareEvent(
  eventName: string,
  props?: Record<string, string | number | boolean>,
): void {
  if (!hasAnalyticsOptIn()) return
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('ep:analytics', { detail: { eventName, props } }))
}
