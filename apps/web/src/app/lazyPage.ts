import { type ComponentType, type LazyExoticComponent, lazy } from 'react'

const LAST_RELOAD_KEY = 'ep.page-reload.v1'
const RETRY_DELAY_MS = 5_000

function reloadSoon(): void {
  const lastReload = Number(window.sessionStorage.getItem(LAST_RELOAD_KEY) ?? 0)
  const wait = Math.max(0, lastReload + RETRY_DELAY_MS - Date.now())
  window.setTimeout(() => {
    window.sessionStorage.setItem(LAST_RELOAD_KEY, String(Date.now()))
    window.location.reload()
  }, wait)
}

export type PreloadablePage = LazyExoticComponent<ComponentType> & {
  preload: () => void
}

/** Browsers remember a failed import, so after a Wi-Fi drop or a new release only a reload helps. */
export function lazyPage<Name extends string>(
  name: Name,
  load: () => Promise<Record<Name, ComponentType>>,
): PreloadablePage {
  let inflight: Promise<{ default: ComponentType }> | null = null
  const start = () => {
    if (!inflight) {
      inflight = load().then((page) => ({ default: page[name] }))
    }
    return inflight
  }
  const Component = lazy(() =>
    start().catch(() => {
      inflight = null
      reloadSoon()
      return new Promise<never>(() => {})
    }),
  ) as PreloadablePage
  Component.preload = () => {
    void start().catch(() => {
      inflight = null
    })
  }
  return Component
}
