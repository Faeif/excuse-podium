/* Excuse Podium Service Worker — minimal app shell cache + silent-during-play Web Push. */

const SHELL_CACHE = 'ep-shell-v2'
const ASSET_CACHE = 'ep-assets-v2'
const MAX_ASSET_CACHE_ENTRIES = 80
const SHELL_URLS = [
  '/offline.html',
  '/manifest.webmanifest',
  '/files/brand/ep-logo.svg',
  '/files/brand/pwa/icon-192.png',
  '/files/brand/pwa/badge-96.png',
]

// Never intercept realtime streams, APIs, auth endpoints, health checks, or the sandbox iframe.
function shouldBypass(request, url) {
  if (request.method !== 'GET') return true
  if (url.origin !== self.location.origin) return true
  if (request.headers.has('range')) return true
  const p = url.pathname
  if (
    p.startsWith('/api/') ||
    p.startsWith('/.well-known/') ||
    p === '/healthz' ||
    p === '/readyz' ||
    p === '/effect-box.html' ||
    p === '/sandbox-box.html' ||
    p === '/sw.js'
  ) {
    return true
  }
  return false
}

// Validate deep-link paths from push payloads so notifications can never open arbitrary origins.
function sanitizeRelativeUrl(raw) {
  if (typeof raw !== 'string') return '/'
  const trimmed = raw.trim()
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/'
  return trimmed
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_URLS))
      .catch(() => {}),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(
        keys.filter((k) => k !== SHELL_CACHE && k !== ASSET_CACHE).map((k) => caches.delete(k)),
      )
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'EP_SKIP_WAITING') {
    void self.skipWaiting()
  }
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (shouldBypass(request, url)) return

  // HTML navigations: network-first so deployments take effect immediately; fall back to offline.html.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cached = await caches.match('/offline.html')
        return cached ?? new Response('Offline', { status: 503 })
      }),
    )
    return
  }

  // Hashed Vite assets: cache-first because filenames contain content hashes.
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.open(ASSET_CACHE).then(async (cache) => {
        const hit = await cache.match(request)
        if (hit) return hit
        const res = await fetch(request)
        if (res.ok && res.type === 'basic') {
          void cache.put(request, res.clone()).then(async () => {
            const keys = await cache.keys()
            if (keys.length > MAX_ASSET_CACHE_ENTRIES) {
              const excess = keys.slice(0, keys.length - MAX_ASSET_CACHE_ENTRIES)
              await Promise.all(excess.map((k) => cache.delete(k)))
            }
          })
        }
        return res
      }),
    )
    return
  }

  // Brand icons and manifest: stale-while-revalidate.
  if (url.pathname.startsWith('/files/brand/pwa/') || url.pathname === '/manifest.webmanifest') {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        const hit = await cache.match(request)
        const networkPromise = fetch(request)
          .then((res) => {
            if (res.ok && res.type === 'basic') {
              void cache.put(request, res.clone())
            }
            return res
          })
          .catch(() => hit)
        return hit ?? networkPromise
      }),
    )
  }
})

self.addEventListener('push', (event) => {
  let data = {}
  if (event.data) {
    try {
      data = event.data.json()
    } catch {
      data = { body: event.data.text() }
    }
  }

  const title =
    typeof data.title === 'string' && data.title.trim() ? data.title.trim() : 'Excuse Podium'
  const body = typeof data.body === 'string' ? data.body.trim() : ''
  const url = sanitizeRelativeUrl(data.url)
  const tag = typeof data.tag === 'string' && data.tag.trim() ? data.tag.trim() : 'ep-general'
  const category = typeof data.category === 'string' ? data.category : 'general'

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      })
      const visibleClients = windowClients.filter((c) => c.visibilityState === 'visible')

      // Spec allows skipping showNotification() when our app window is currently visible.
      // Forward to the app so gameplay/recording/projector screens stay 100% silent while normal screens show a quiet toast.
      if (visibleClients.length > 0) {
        for (const client of visibleClients) {
          client.postMessage({
            type: 'EP_PUSH_RECEIVED',
            payload: { title, body, url, tag, category },
          })
        }
        return
      }

      await self.registration.showNotification(title, {
        body,
        icon: '/files/brand/pwa/icon-192.png',
        badge: '/files/brand/pwa/badge-96.png',
        tag,
        renotify: Boolean(data.renotify),
        data: { url, category },
      })
    })(),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const targetPath = sanitizeRelativeUrl(event.notification.data?.url)
  const targetUrl = new URL(targetPath, self.location.origin).href

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      })
      for (const client of windowClients) {
        if (new URL(client.url).origin === self.location.origin && 'focus' in client) {
          await client.focus()
          if ('navigate' in client) {
            await client.navigate(targetUrl).catch(() => {})
          }
          return
        }
      }
      if (self.clients.openWindow) {
        await self.clients.openWindow(targetUrl)
      }
    })(),
  )
})

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      })
      for (const client of windowClients) {
        client.postMessage({ type: 'EP_PUSH_SUBSCRIPTION_CHANGED' })
      }
    })(),
  )
})
