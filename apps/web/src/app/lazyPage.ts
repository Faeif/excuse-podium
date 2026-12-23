import { type ComponentType, lazy } from 'react'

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

/** Browsers remember a failed import, so after a Wi-Fi drop or a new release only a reload helps. */
export function lazyPage<Name extends string>(
  name: Name,
  load: () => Promise<Record<Name, ComponentType>>,
) {
  return lazy(() =>
    load().then(
      (page) => ({ default: page[name] }),
      () => {
        reloadSoon()
        return new Promise<never>(() => {})
      },
    ),
  )
}
