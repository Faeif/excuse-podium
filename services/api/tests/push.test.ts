import { createDecipheriv, createECDH, hkdfSync, randomBytes } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import {
  InMemoryPushSubscriptionStore,
  MAX_PUSH_DEVICES_PER_USER,
} from '../src/adapters/pushSubscriptions.ts'
import { createInMemoryPushGuardStore, WebPushDispatcher } from '../src/adapters/webPush.ts'
import { createApp } from '../src/app.ts'
import { renderPushNotification } from '../src/domain/pushCopy.ts'
import {
  isAllowedPushHost,
  isQuietHoursBangkok,
  isStoryPlayMilestone,
  sanitizePushTargetUrl,
  validatePushSubscriptionInput,
} from '../src/domain/pushEndpoint.ts'
import {
  buildVapidAuthHeader,
  encryptPushPayload,
  generateVapidKeys,
} from '../src/domain/webPushCrypto.ts'
import { parseApiEnv } from '../src/lib/env.ts'
import { createLogger } from '../src/lib/logger.ts'

function makeSubscriberKeys() {
  const ecdh = createECDH('prime256v1')
  ecdh.generateKeys()
  const auth = randomBytes(16)
  return {
    ecdh,
    p256dh: ecdh.getPublicKey().toString('base64url'),
    auth: auth.toString('base64url'),
    p256dhBytes: ecdh.getPublicKey(),
    authBytes: auth,
  }
}

/** Independent RFC 8291 aes128gcm decryptor used to prove round-trip crypto correctness. */
function decryptAes128Gcm(body: Buffer, clientEcdh: ReturnType<typeof createECDH>, auth: Buffer) {
  const salt = body.subarray(0, 16)
  const rs = body.readUInt32BE(16)
  expect(rs).toBe(4096)
  const idlen = body.readUInt8(20)
  expect(idlen).toBe(65)
  const asPublic = body.subarray(21, 21 + idlen)
  const ciphertextWithTag = body.subarray(21 + idlen)
  const ciphertext = ciphertextWithTag.subarray(0, ciphertextWithTag.length - 16)
  const authTag = ciphertextWithTag.subarray(ciphertextWithTag.length - 16)

  const shared = clientEcdh.computeSecret(asPublic)
  const keyInfo = Buffer.concat([
    Buffer.from('WebPush: info\0', 'utf8'),
    clientEcdh.getPublicKey(),
    asPublic,
  ])
  const ikm = Buffer.from(hkdfSync('sha256', shared, auth, keyInfo, 32))
  const cek = Buffer.from(
    hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16),
  )
  const nonce = Buffer.from(
    hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12),
  )

  const decipher = createDecipheriv('aes-128-gcm', cek, nonce)
  decipher.setAuthTag(authTag)
  const padded = Buffer.concat([decipher.update(ciphertext), decipher.final()])
  expect(padded[padded.length - 1]).toBe(0x02)
  return padded.subarray(0, padded.length - 1).toString('utf8')
}

function makeTestEnv(extra: Record<string, string> = {}) {
  return parseApiEnv({
    NODE_ENV: 'test',
    BETTER_AUTH_SECRET: 'a'.repeat(40),
    ROOM_TOKEN_SECRET: 'b'.repeat(40),
    DATABASE_URL: 'postgres://localhost/test',
    REDIS_URL: 'redis://localhost:6379',
    ...extra,
  })
}

describe('pushEndpoint SSRF and boundary validation', () => {
  it('allows trusted Web Push vendor hosts and rejects SSRF / internal targets', () => {
    expect(isAllowedPushHost('fcm.googleapis.com')).toBe(true)
    expect(isAllowedPushHost('web.push.apple.com')).toBe(true)
    expect(isAllowedPushHost('updates.push.services.mozilla.com')).toBe(true)
    expect(isAllowedPushHost('wns2-sg2p.notify.windows.com')).toBe(true)

    expect(isAllowedPushHost('169.254.169.254')).toBe(false)
    expect(isAllowedPushHost('127.0.0.1')).toBe(false)
    expect(isAllowedPushHost('metadata.google.internal')).toBe(false)
    expect(isAllowedPushHost('evil-fcm.googleapis.com.attacker.com')).toBe(false)
    expect(isAllowedPushHost('localhost')).toBe(false)
  })

  it('validates https, no credentials, key lengths, and safe target URLs', () => {
    const keys = makeSubscriberKeys()
    const valid = validatePushSubscriptionInput({
      endpoint: 'https://fcm.googleapis.com/fcm/send/abc123',
      p256dh: keys.p256dh,
      auth: keys.auth,
    })
    expect(valid.ok).toBe(true)

    expect(
      validatePushSubscriptionInput({
        endpoint: 'http://fcm.googleapis.com/fcm/send/abc123',
        p256dh: keys.p256dh,
        auth: keys.auth,
      }),
    ).toEqual({ ok: false, reason: 'https_required' })

    expect(
      validatePushSubscriptionInput({
        endpoint: 'https://169.254.169.254/computeMetadata/v1/',
        p256dh: keys.p256dh,
        auth: keys.auth,
      }),
    ).toEqual({ ok: false, reason: 'disallowed_push_host' })

    expect(
      validatePushSubscriptionInput({
        endpoint: 'https://fcm.googleapis.com/fcm/send/abc123',
        p256dh: 'short',
        auth: keys.auth,
      }),
    ).toEqual({ ok: false, reason: 'invalid_p256dh' })

    expect(sanitizePushTargetUrl('/challenge/123')).toBe('/challenge/123')
    expect(sanitizePushTargetUrl('https://evil.example')).toBe('/')
    expect(sanitizePushTargetUrl('//evil.example')).toBe('/')
  })

  it('computes Bangkok quiet hours and story play milestones accurately', () => {
    // 23:00 Bangkok = 16:00 UTC
    expect(isQuietHoursBangkok(new Date('2026-12-28T16:00:00Z'))).toBe(true)
    // 07:30 Bangkok = 00:30 UTC
    expect(isQuietHoursBangkok(new Date('2026-12-28T00:30:00Z'))).toBe(true)
    // 14:00 Bangkok = 07:00 UTC
    expect(isQuietHoursBangkok(new Date('2026-12-28T07:00:00Z'))).toBe(false)

    expect(isStoryPlayMilestone(1)).toBe(true)
    expect(isStoryPlayMilestone(10)).toBe(true)
    expect(isStoryPlayMilestone(11)).toBe(false)
  })
})

describe('webPushCrypto RFC 8291 & RFC 8292 compliance', () => {
  it('matches the official RFC 8291 Section 5 test vector byte-for-byte', () => {
    // Official RFC 8291 Section 5 test inputs
    const uaPublic = Buffer.from(
      'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
      'base64url',
    )
    const authSecret = Buffer.from('BTBZMqHH6r4Tts7J_aSIgg', 'base64url')
    const asPrivate = Buffer.from('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', 'base64url')
    const salt = Buffer.from('DGv6ra1nlYgDCS1FRnbzlw', 'base64url')
    const plaintext = Buffer.from('When I grow up, I want to be a watermelon', 'utf8')

    const { ciphertext } = encryptPushPayload(plaintext, uaPublic, authSecret, {
      salt,
      serverPrivateKey: asPrivate,
    })

    const expectedRfc8291 = Buffer.from(
      'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
      'base64url',
    )
    expect(ciphertext.equals(expectedRfc8291)).toBe(true)
  })

  it('encrypts and decrypts payloads round-trip and builds valid VAPID ES256 headers', () => {
    const vapid = generateVapidKeys()
    const authHeader = buildVapidAuthHeader('https://fcm.googleapis.com', {
      ...vapid,
      subject: 'mailto:ops@excusepodium.app',
    })
    expect(authHeader).toMatch(/^vapid t=[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+, k=/)

    const sub = makeSubscriberKeys()
    const payload = JSON.stringify({ title: 'Test', body: 'Hello', url: '/inbox' })
    const encrypted = encryptPushPayload(Buffer.from(payload), sub.p256dhBytes, sub.authBytes)
    const decrypted = decryptAes128Gcm(encrypted.ciphertext, sub.ecdh, sub.authBytes)
    expect(decrypted).toBe(payload)
  })
})

describe('renderPushNotification localization from @ep/i18n', () => {
  it('renders localized notifications and strips control characters', () => {
    const th = renderPushNotification('th', {
      kind: 'challenge_reply',
      responderName: 'สมชาย\n\r\t',
    })
    expect(th.title).toContain('สมชาย')
    expect(th.title).not.toContain('\n')

    const en = renderPushNotification('en', {
      kind: 'story_milestone',
      storyTitle: 'Late for Class',
      playCount: 10,
    })
    expect(en.title).toContain('Late for Class')
    expect(en.title).toContain('10')
  })
})

describe('WebPushDispatcher silence, quiet hours, caps, and auto-pruning', () => {
  it('suppresses non-urgent push during active gameplay, enforces quiet hours, and prunes 410 Gone', async () => {
    const vapid = generateVapidKeys()
    const store = new InMemoryPushSubscriptionStore()
    const guards = createInMemoryPushGuardStore()
    const sub = makeSubscriberKeys()

    await store.upsert({
      userId: 'user-1',
      endpoint: 'https://fcm.googleapis.com/fcm/send/dev-1',
      p256dh: sub.p256dh,
      auth: sub.auth,
      locale: 'en',
      quietHoursEnabled: true,
    })

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response('', { status: 201 }))
    // 14:00 Bangkok (daytime)
    let fakeNow = new Date('2026-12-28T07:00:00Z')
    const dispatcher = new WebPushDispatcher({
      store,
      guards,
      vapid: { ...vapid, subject: 'mailto:ops@excusepodium.app' },
      fetchFn: fetchMock,
      now: () => fakeNow,
    })

    // 1. Active play suppresses non-urgent push
    await dispatcher.markUserActivePlay('user-1')
    const suppressed = await dispatcher.dispatch({
      userId: 'user-1',
      category: 'challenge_reply',
      urgent: false,
      ttlSeconds: 86_400,
      tag: 'ch-1',
      url: '/challenge/1',
      event: { kind: 'challenge_reply', responderName: 'Alex' },
    })
    expect(suppressed.skippedReason).toBe('active_play')
    expect(fetchMock).not.toHaveBeenCalled()

    // 2. Urgent push (voice ready) still goes through when needed
    const urgentResult = await dispatcher.dispatch({
      userId: 'user-1',
      category: 'voice_ready',
      urgent: true,
      ttlSeconds: 3600,
      tag: 'vc-1',
      url: '/settings?tab=audio',
      event: { kind: 'voice_ready', voiceName: 'Boss' },
    })
    expect(urgentResult.delivered).toBe(1)
    expect(fetchMock).toHaveBeenCalledTimes(1)

    // 3. Quiet hours (23:00 Bangkok) suppresses non-urgent push
    const freshGuards = createInMemoryPushGuardStore()
    fakeNow = new Date('2026-12-28T16:00:00Z')
    const quietDispatcher = new WebPushDispatcher({
      store,
      guards: freshGuards,
      vapid: { ...vapid, subject: 'mailto:ops@excusepodium.app' },
      fetchFn: fetchMock,
      now: () => fakeNow,
    })
    const quietResult = await quietDispatcher.dispatch({
      userId: 'user-1',
      category: 'story_review',
      urgent: false,
      ttlSeconds: 86_400,
      tag: 'rev-1',
      url: '/s/abc',
      event: { kind: 'story_review_approved', storyTitle: 'My Case' },
    })
    expect(quietResult.skippedReason).toBe('filtered_by_prefs_or_quiet_hours')

    // 4. HTTP 410 Gone auto-prunes subscription from store
    fakeNow = new Date('2026-12-28T07:00:00Z')
    fetchMock.mockResolvedValueOnce(new Response('', { status: 410 }))
    const pruned = await quietDispatcher.dispatch({
      userId: 'user-1',
      category: 'story_review',
      urgent: false,
      ttlSeconds: 86_400,
      tag: 'rev-2',
      url: '/s/abc',
      event: { kind: 'story_review_approved', storyTitle: 'My Case' },
    })
    expect(pruned.pruned).toBe(1)
    expect(await store.listByUser('user-1')).toHaveLength(0)
  })
})

describe('Push HTTP routes', () => {
  it('supports vapid-key, subscribe (with SSRF rejection & 5-device cap), prefs, unsubscribe, and internal dispatch', async () => {
    const vapid = generateVapidKeys()
    const env = makeTestEnv({
      VAPID_PUBLIC_KEY: vapid.publicKey,
      VAPID_PRIVATE_KEY: vapid.privateKey,
      VAPID_SUBJECT: 'mailto:ops@excusepodium.app',
      PUSH_DISPATCH_SECRET: 'super-secret-dispatch-token-1234',
    })
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response('', { status: 201 }))
    let currentUser: string | null = 'user-abc'

    const app = createApp({
      env,
      logger: createLogger('silent'),
      checkPostgres: async () => ({ ok: true, rttMs: 1 }),
      checkRedis: async () => ({ ok: true, rttMs: 1 }),
      authHandler: () => new Response('ok'),
      fetchFn: fetchMock,
      billing: {
        getAuthUserId: async () => currentUser,
      },
    })

    // Public VAPID key
    const keyRes = await app.request('/api/push/vapid-key')
    expect(keyRes.status).toBe(200)
    expect(await keyRes.json()).toEqual({ enabled: true, publicKey: vapid.publicKey })

    // SSRF endpoint rejected with 400
    const keys = makeSubscriberKeys()
    const ssrfRes = await app.request('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        endpoint: 'https://169.254.169.254/latest/meta-data/',
        keys: { p256dh: keys.p256dh, auth: keys.auth },
        locale: 'th',
      }),
    })
    expect(ssrfRes.status).toBe(400)

    // Subscribe 6 devices -> capped at MAX_PUSH_DEVICES_PER_USER (5)
    for (let i = 1; i <= MAX_PUSH_DEVICES_PER_USER + 1; i += 1) {
      const k = makeSubscriberKeys()
      const res = await app.request('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          endpoint: `https://fcm.googleapis.com/fcm/send/dev-${i}`,
          keys: { p256dh: k.p256dh, auth: k.auth },
          locale: 'th',
        }),
      })
      expect(res.status).toBe(201)
    }

    const statusRes = await app.request('/api/push/status')
    expect(statusRes.status).toBe(200)
    const status = (await statusRes.json()) as { deviceCount: number; subscribed: boolean }
    expect(status.subscribed).toBe(true)
    expect(status.deviceCount).toBe(MAX_PUSH_DEVICES_PER_USER)

    // Update prefs
    const prefsRes = await app.request('/api/push/prefs', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        locale: 'en',
        quietHoursEnabled: false,
        prefs: { daily_reminder: true },
      }),
    })
    expect(prefsRes.status).toBe(200)
    const prefsJson = (await prefsRes.json()) as {
      locale: string
      quietHoursEnabled: boolean
      prefs: { daily_reminder: boolean }
    }
    expect(prefsJson.locale).toBe('en')
    expect(prefsJson.quietHoursEnabled).toBe(false)
    expect(prefsJson.prefs.daily_reminder).toBe(true)

    // Internal Pub/Sub dispatch rejects missing/wrong secret and succeeds with valid secret
    const badDispatch = await app.request('/api/internal/push/dispatch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-ep-push-secret': 'wrong' },
      body: JSON.stringify({ message: { data: 'e30=' } }),
    })
    expect(badDispatch.status).toBe(401)

    const jobData = Buffer.from(
      JSON.stringify({
        userId: 'user-abc',
        category: 'voice_ready',
        urgent: true,
        ttlSeconds: 3600,
        tag: 'vc-99',
        url: '/settings?tab=audio',
        event: { kind: 'voice_ready', voiceName: 'Radio Host' },
      }),
      'utf8',
    ).toString('base64')

    const goodDispatch = await app.request('/api/internal/push/dispatch', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-ep-push-secret': 'super-secret-dispatch-token-1234',
      },
      body: JSON.stringify({ message: { data: jobData } }),
    })
    expect(goodDispatch.status).toBe(200)
    expect(fetchMock).toHaveBeenCalled()

    // Unauthenticated status rejected with 401
    currentUser = null
    const unauth = await app.request('/api/push/status')
    expect(unauth.status).toBe(401)
  })
})
