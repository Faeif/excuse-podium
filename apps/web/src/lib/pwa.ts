import type {
  Locale,
  PushPreferences,
  PushStatusResponse,
  PushVapidKeyResponse,
} from '@ep/contracts'

export type IncomingPushMessage = {
  title: string
  body: string
  url: string
  tag: string
  category: string
}

export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

type Listener<T> = (value: T) => void

let waitingWorker: ServiceWorker | null = null
let deferredInstallPrompt: BeforeInstallPromptEvent | null = null
let swRegistered = false

const updateListeners = new Set<Listener<boolean>>()
const installListeners = new Set<Listener<BeforeInstallPromptEvent | null>>()
const pushListeners = new Set<Listener<IncomingPushMessage>>()

/**
 * Routes where players are recording voice, playing live, or projecting a room on screen.
 * Push toasts and app update prompts MUST remain completely silent on these routes.
 */
export function isSilentGameplayRoute(pathname: string): boolean {
  if (/^\/stories\/[^/]+\/play$/.test(pathname)) return true
  if (/^\/create\/[^/]+\/play$/.test(pathname)) return true
  if (pathname.startsWith('/j/')) return true
  if (pathname.startsWith('/watch/')) return true
  if (pathname.startsWith('/room/') && !pathname.endsWith('/setup')) return true
  return false
}

export function isStandaloneDisplay(): boolean {
  if (typeof window === 'undefined') return false
  const nav = navigator as Navigator & { standalone?: boolean }
  return (
    Boolean(nav.standalone) || window.matchMedia?.('(display-mode: standalone)').matches === true
  )
}

export function isIosBrowser(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent || ''
  const isTouchMac = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1
  return /iPhone|iPad|iPod/i.test(ua) || isTouchMac
}

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  )
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isPushSupported()) return 'unsupported'
  return Notification.permission
}

function urlBase64ToUint8Array(base64Url: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64Url.length % 4)) % 4)
  const base64 = (base64Url + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  const buffer = new ArrayBuffer(raw.length)
  const output = new Uint8Array(buffer)
  for (let i = 0; i < raw.length; i += 1) {
    output[i] = raw.charCodeAt(i)
  }
  return output
}

function emitUpdateReady(ready: boolean): void {
  for (const fn of updateListeners) fn(ready)
}

function emitInstallPrompt(event: BeforeInstallPromptEvent | null): void {
  for (const fn of installListeners) fn(event)
}

function emitPushMessage(msg: IncomingPushMessage): void {
  for (const fn of pushListeners) fn(msg)
}

export function onAppUpdateReady(listener: Listener<boolean>): () => void {
  updateListeners.add(listener)
  listener(Boolean(waitingWorker))
  return () => updateListeners.delete(listener)
}

export function onInstallPromptChange(
  listener: Listener<BeforeInstallPromptEvent | null>,
): () => void {
  installListeners.add(listener)
  listener(deferredInstallPrompt)
  return () => installListeners.delete(listener)
}

export function onIncomingPushMessage(listener: Listener<IncomingPushMessage>): () => void {
  pushListeners.add(listener)
  return () => pushListeners.delete(listener)
}

export async function triggerNativeInstallPrompt(): Promise<
  'accepted' | 'dismissed' | 'unavailable'
> {
  if (!deferredInstallPrompt) return 'unavailable'
  const promptEvent = deferredInstallPrompt
  deferredInstallPrompt = null
  emitInstallPrompt(null)
  await promptEvent.prompt()
  const { outcome } = await promptEvent.userChoice
  return outcome
}

export function applyAppUpdate(): void {
  if (!waitingWorker) return
  let reloaded = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloaded) return
    reloaded = true
    window.location.reload()
  })
  waitingWorker.postMessage({ type: 'EP_SKIP_WAITING' })
}

export function initPwaRuntime(): void {
  if (typeof window === 'undefined' || swRegistered) return
  swRegistered = true

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferredInstallPrompt = event as BeforeInstallPromptEvent
    emitInstallPrompt(deferredInstallPrompt)
  })

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null
    emitInstallPrompt(null)
  })

  if (!('serviceWorker' in navigator)) return

  navigator.serviceWorker.addEventListener('message', (event) => {
    const data = event.data as { type?: string; payload?: IncomingPushMessage } | null
    if (data?.type === 'EP_PUSH_RECEIVED' && data.payload) {
      emitPushMessage(data.payload)
    } else if (data?.type === 'EP_PUSH_SUBSCRIPTION_CHANGED') {
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        void navigator.serviceWorker.ready
          .then((reg) => reg.pushManager.getSubscription())
          .then(async (sub) => {
            if (!sub) return
            const json = sub.toJSON()
            if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return
            await fetch('/api/push/subscribe', {
              method: 'POST',
              credentials: 'include',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                endpoint: json.endpoint,
                keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
              }),
            }).catch(() => {})
          })
          .catch(() => {})
      }
    }
  })

  if (import.meta.env.DEV) return

  window.addEventListener('load', () => {
    void navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        if (reg.waiting) {
          waitingWorker = reg.waiting
          emitUpdateReady(true)
        }
        reg.addEventListener('updatefound', () => {
          const installing = reg.installing
          if (!installing) return
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              waitingWorker = installing
              emitUpdateReady(true)
            }
          })
        })
      })
      .catch(() => {})
  })
}

export async function fetchPushVapidKey(): Promise<PushVapidKeyResponse> {
  const res = await fetch('/api/push/vapid-key', { credentials: 'include' })
  if (!res.ok) return { enabled: false, publicKey: null }
  return (await res.json()) as PushVapidKeyResponse
}

export async function fetchPushStatus(): Promise<PushStatusResponse | null> {
  const res = await fetch('/api/push/status', { credentials: 'include' })
  if (!res.ok) return null
  return (await res.json()) as PushStatusResponse
}

export async function subscribeDevicePush(locale: Locale): Promise<PushStatusResponse> {
  if (!isPushSupported()) throw new Error('PUSH_UNSUPPORTED')
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new Error('PUSH_DENIED')

  const { enabled, publicKey } = await fetchPushVapidKey()
  if (!enabled || !publicKey) throw new Error('PUSH_NOT_CONFIGURED')

  const registration =
    (await navigator.serviceWorker.getRegistration('/')) ??
    (await navigator.serviceWorker.register('/sw.js', { scope: '/' }))
  await navigator.serviceWorker.ready

  let subscription = await registration.pushManager.getSubscription()
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    })
  }

  const json = subscription.toJSON()
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
    throw new Error('PUSH_KEYS_MISSING')
  }

  const res = await fetch('/api/push/subscribe', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      endpoint: json.endpoint,
      keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
      locale,
    }),
  })
  if (!res.ok) throw new Error('PUSH_SUBSCRIBE_FAILED')
  return (await res.json()) as PushStatusResponse
}

export async function unsubscribeDevicePush(): Promise<PushStatusResponse | null> {
  if (!isPushSupported()) return null
  const registration = await navigator.serviceWorker.getRegistration('/')
  const subscription = await registration?.pushManager.getSubscription()
  if (!subscription) return null

  const endpoint = subscription.endpoint
  const res = await fetch('/api/push/subscribe', {
    method: 'DELETE',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ endpoint }),
  }).catch(() => null)

  await subscription.unsubscribe().catch(() => {})
  if (!res?.ok) return null
  return (await res.json()) as PushStatusResponse
}

export async function updatePushPreferences(patch: {
  locale?: Locale
  prefs?: Partial<PushPreferences>
  quietHoursEnabled?: boolean
}): Promise<PushStatusResponse> {
  const res = await fetch('/api/push/prefs', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  })
  if (!res.ok) throw new Error('PUSH_PREFS_FAILED')
  return (await res.json()) as PushStatusResponse
}
