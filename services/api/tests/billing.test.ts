import { createHmac } from 'node:crypto'
import { describe, expect, test } from 'vitest'
import { createApp } from '../src/app.ts'
import {
  COIN_COSTS,
  DAILY_CHECKIN_COINS,
  DAY7_STREAK_BONUS_COINS,
  getCoinPack,
  InMemoryWalletStore,
  MAX_PROMO_BALANCE,
  resolveCheckoutPaymentMethods,
  verifyStripeWebhookSignature,
  WELCOME_PROMO_COINS,
} from '../src/domain/billing.ts'
import { LIVEKIT_MAX_METERED_TTL_SECONDS } from '../src/domain/liveTalk.ts'
import { planOf } from '../src/domain/plan.ts'
import { signPlayerToken } from '../src/domain/roomToken.ts'
import { parseApiEnv } from '../src/lib/env.ts'
import { createLogger } from '../src/lib/logger.ts'

const ROOM_SECRET = 'room-secret-for-billing-tests-32-chars!!'
const WEBHOOK_SECRET = 'whsec_test_secret_for_billing_unit_tests'

function makeStripeSig(rawBody: string, secret: string, ts = Math.floor(Date.now() / 1000)) {
  const sig = createHmac('sha256', secret).update(`${ts}.${rawBody}`).digest('hex')
  return `t=${ts},v1=${sig}`
}

function makeEnv(extra: Record<string, string> = {}) {
  return parseApiEnv({
    NODE_ENV: 'test',
    APP_ORIGIN: 'http://localhost:5173',
    BETTER_AUTH_URL: 'http://localhost:5173',
    BETTER_AUTH_SECRET: 'better-auth-secret-32-chars-minimum!!',
    ROOM_TOKEN_SECRET: ROOM_SECRET,
    DATABASE_URL: 'postgres://localhost/test',
    REDIS_URL: 'redis://localhost:6379',
    LLM_MODE: 'mock',
    VOICE_MODE: 'mock',
    LIVE_MODE: 'on',
    STRIPE_SECRET_KEY: 'sk_test_mock_key',
    STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
    ...extra,
  })
}

function makeToken(playerId = 'p_coin_1', roomCode = 'R329') {
  return signPlayerToken(
    {
      roomCode,
      playerId,
      seat: 1,
      role: 'defendant',
      exp: Math.floor(Date.now() / 1000) + 3600,
    },
    ROOM_SECRET,
  )
}

describe('Coin Wallet Ledger & Stripe Billing (THB + USD)', () => {
  test('enforces PromptPay-only on <=79 THB packs, PromptPay+Card on 149+ THB, and Card on USD/subscriptions', () => {
    expect(resolveCheckoutPaymentMethods(getCoinPack('first_topup_29'), 'thb')).toEqual([
      'promptpay',
    ])
    expect(resolveCheckoutPaymentMethods(getCoinPack('mic_39'), 'thb')).toEqual(['promptpay'])
    expect(resolveCheckoutPaymentMethods(getCoinPack('smooth_79'), 'thb')).toEqual(['promptpay'])
    expect(resolveCheckoutPaymentMethods(getCoinPack('legend_149'), 'thb')).toEqual([
      'promptpay',
      'card',
    ])
    expect(resolveCheckoutPaymentMethods(getCoinPack('mogul_599'), 'thb')).toEqual([
      'promptpay',
      'card',
    ])
    expect(resolveCheckoutPaymentMethods(getCoinPack('legend_149'), 'usd')).toEqual(['card'])
    expect(resolveCheckoutPaymentMethods(getCoinPack('pass_99'), 'thb')).toEqual(['card'])
  })

  test('Podium Club 6-rank Hybrid VIP awards rank-up bonuses, active discounts, and Pass daily +15 coins', async () => {
    const store = new InMemoryWalletStore()
    const t0 = new Date('2026-12-21T10:00:00+07:00')

    // Buying showrunner_299 (299 VIP pts) jumps Lv.0 -> Lv.3 (Gold Podium):
    // Rank-up bonuses = 20 (Lv1) + 30 (Lv2) + 50 (Lv3) = +100 paid coins + 1 free voice clone slot!
    const topup = await store.creditCoins(
      {
        userId: 'vip-user',
        paidDelta: 2150,
        vipPointsDelta: 299,
        reason: 'stripe:showrunner_299',
        idempotencyKey: 'evt_vip_299',
      },
      t0,
    )
    expect(topup.applied).toBe(true)
    expect(topup.wallet.vip.level).toBe(3)
    expect(topup.wallet.vip.isActive).toBe(true)
    expect(topup.wallet.vip.freeVoiceClonesRemaining).toBe(1)
    expect(topup.wallet.vip.perks.voiceNoteCost).toBe(1)
    expect(topup.wallet.vip.perks.voiceCloneCost).toBe(35)
    expect(topup.wallet.vip.perks.directorNotesMax).toBe(10)
    expect(topup.wallet.paidBalance).toBe(2150 + 100)

    // After 31 days without renewing: permanent level (3) & directorNotesMax (10) stay, active buffs pause
    const tExpired = new Date(t0.getTime() + 31 * 86_400_000)
    const expiredSnap = await store.getOrInitWallet('vip-user', tExpired)
    expect(expiredSnap.vip.level).toBe(3)
    expect(expiredSnap.vip.isActive).toBe(false)
    expect(expiredSnap.vip.perks.directorNotesMax).toBe(10)
    expect(expiredSnap.vip.perks.voiceNoteCost).toBe(COIN_COSTS.voiceNote)

    // Subscribing to pass_99 reactivates VIP and unlocks +15 daily Pass coins
    await store.creditCoins(
      {
        userId: 'vip-user',
        paidDelta: 300,
        extendPassDays: 31,
        vipPointsDelta: 99,
        reason: 'stripe:pass_99',
        idempotencyKey: 'evt_pass_99',
      },
      tExpired,
    )
    const daily1 = await store.claimPassDaily('vip-user', tExpired)
    expect(daily1.claimed).toBe(true)
    expect(daily1.coinsAwarded).toBe(15)
    const dailyDup = await store.claimPassDaily('vip-user', tExpired)
    expect(dailyDup.claimed).toBe(false)
  })

  test('wallet grants welcome promo coins, drains promo before paid, expires promo at 7d, never expires paid', async () => {
    const store = new InMemoryWalletStore()
    const t0 = new Date('2026-12-21T03:00:00+07:00')

    const w0 = await store.getOrInitWallet('u1', t0)
    expect(w0.promoBalance).toBe(WELCOME_PROMO_COINS)
    expect(w0.paidBalance).toBe(0)
    expect(w0.liveMinutesRemaining).toBe(
      Math.floor(WELCOME_PROMO_COINS / COIN_COSTS.liveVoicePerMin),
    )

    await store.creditCoins(
      { userId: 'u1', paidDelta: 500, reason: 'stripe:party_89', idempotencyKey: 'evt_1' },
      t0,
    )
    // Spend 120 -> takes WELCOME_PROMO_COINS from promo first, then remainder from paid
    const expectedPaidAfter = 500 - (120 - WELCOME_PROMO_COINS)
    const s1 = await store.spendCoins(
      { userId: 'u1', amount: 120, reason: 'live_voice', idempotencyKey: 'tick_1' },
      t0,
    )
    expect(s1.ok).toBe(true)
    expect(s1.wallet.promoBalance).toBe(0)
    expect(s1.wallet.paidBalance).toBe(expectedPaidAfter)

    // Duplicate idempotencyKey does NOT double-spend
    const s1Dup = await store.spendCoins(
      { userId: 'u1', amount: 120, reason: 'live_voice', idempotencyKey: 'tick_1' },
      t0,
    )
    expect(s1Dup.alreadyProcessed).toBe(true)
    expect(s1Dup.wallet.paidBalance).toBe(expectedPaidAfter)

    // Daily check-in awards +20 promo, expires 8 days later while paid balance stays intact
    const d1 = await store.claimDailyCheckin('u1', t0)
    expect(d1.claimed).toBe(true)
    expect(d1.coinsAwarded).toBe(DAILY_CHECKIN_COINS)

    const d1Dup = await store.claimDailyCheckin('u1', t0)
    expect(d1Dup.claimed).toBe(false)

    // 7-day streak awards +20 + +50 bonus on Day 7
    let streakWallet = d1.wallet
    for (let day = 1; day <= 6; day++) {
      const nextDay = new Date(t0.getTime() + day * 86_400_000)
      const res = await store.claimDailyCheckin('u1', nextDay)
      expect(res.claimed).toBe(true)
      if (day === 6) {
        expect(res.streak).toBe(7)
        expect(res.isDay7Bonus).toBe(true)
        expect(res.coinsAwarded).toBe(DAILY_CHECKIN_COINS + DAY7_STREAK_BONUS_COINS)
      }
      streakWallet = res.wallet
    }
    expect(streakWallet.promoBalance).toBeGreaterThan(0)

    // After 8 days of inactivity, promo expires to 0 while paidBalance stays intact forever
    const tExpired = new Date(t0.getTime() + 15 * 86_400_000)
    const afterExp = await store.getOrInitWallet('u1', tExpired)
    expect(afterExp.promoBalance).toBe(0)
    expect(afterExp.paidBalance).toBe(expectedPaidAfter)
  })

  test('verifies Stripe webhook signature and rejects tampered or stale timestamps', () => {
    const body = '{"id":"evt_test"}'
    const now = 1_800_000_000
    const goodSig = makeStripeSig(body, WEBHOOK_SECRET, now)
    expect(
      verifyStripeWebhookSignature({
        rawBody: body,
        signatureHeader: goodSig,
        webhookSecret: WEBHOOK_SECRET,
        nowSeconds: now + 10,
      }),
    ).toBe(true)
    expect(
      verifyStripeWebhookSignature({
        rawBody: body,
        signatureHeader: goodSig,
        webhookSecret: WEBHOOK_SECRET,
        nowSeconds: now + 400,
      }),
    ).toBe(false)
    expect(
      verifyStripeWebhookSignature({
        rawBody: '{"id":"evt_tampered"}',
        signatureHeader: goodSig,
        webhookSecret: WEBHOOK_SECRET,
        nowSeconds: now + 10,
      }),
    ).toBe(false)
  })

  test('Checkout -> Webhook -> Idempotent credit -> On-demand Voice Note 2-coin debit end-to-end', async () => {
    const walletStore = new InMemoryWalletStore()
    let capturedBody = ''
    const app = createApp({
      env: makeEnv({ VOICE_MODE: 'soniox', SONIOX_API_KEY: 'sx_test' }),
      logger: createLogger('silent'),
      checkPostgres: async () => ({ ok: true, rttMs: 1 }),
      checkRedis: async () => ({ ok: true, rttMs: 1 }),
      authHandler: () => new Response('ok'),
      billing: { walletStore, getAuthUserId: async () => 'auth_coin_1' },
      fetchFn: async (input, init) => {
        const url = String(input)
        if (url.includes('api.stripe.com/v1/checkout/sessions')) {
          capturedBody = String(init?.body ?? '')
          return Response.json({
            id: 'cs_test_123',
            url: 'https://checkout.stripe.com/c/pay/cs_test_123',
          })
        }
        return new Response(new Uint8Array([0x49, 0x44, 0x33]), {
          status: 200,
          headers: { 'content-type': 'audio/mpeg' },
        })
      },
    })

    const token = makeToken('p_coin_1', 'R329')

    // 1. Checkout for first_topup_29 in THB -> strictly promptpay only!
    const coRes = await app.request('/api/billing/checkout', {
      method: 'POST',
      headers: {
        origin: 'http://localhost:5173',
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ packId: 'first_topup_29', currency: 'thb' }),
    })
    expect(coRes.status).toBe(200)
    const coJson = (await coRes.json()) as { checkoutUrl: string; paymentMethods: string[] }
    expect(coJson.checkoutUrl).toContain('checkout.stripe.com')
    expect(coJson.paymentMethods).toEqual(['promptpay'])
    // Stripe 2026-12+ rejects payment_method_types on Checkout Sessions (uses Dynamic Payment Methods).
    expect(capturedBody).not.toContain('payment_method_types')
    const order = new URLSearchParams(capturedBody)
    expect(order.get('line_items[0][price_data][unit_amount]')).toBe('2900')
    expect(order.get('line_items[0][price_data][product_data][name]')).toContain('300 เหรียญ')

    // Somebody reading English pays in baht too, and must not get a Thai receipt.
    await app.request('/api/billing/checkout', {
      method: 'POST',
      headers: {
        origin: 'http://localhost:5173',
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ packId: 'first_topup_29', currency: 'thb', locale: 'en' }),
    })
    const english = new URLSearchParams(capturedBody)
    expect(english.get('line_items[0][price_data][currency]')).toBe('thb')
    expect(english.get('line_items[0][price_data][product_data][name]')).not.toMatch(
      /\p{Script=Thai}/u,
    )

    // 2. Stripe Webhook delivers checkout.session.completed (no Origin header!)
    // Authenticated user starts at WELCOME_PROMO_COINS (100), so +300 -> 400!
    const eventPayload = JSON.stringify({
      id: 'evt_topup_001',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_test_123',
          payment_status: 'paid',
          client_reference_id: 'auth_coin_1',
          metadata: {
            user_id: 'auth_coin_1',
            pack_id: 'first_topup_29',
            coins: '300',
          },
        },
      },
    })
    const wh1 = await app.request('/api/billing/webhook', {
      method: 'POST',
      headers: { 'stripe-signature': makeStripeSig(eventPayload, WEBHOOK_SECRET) },
      body: eventPayload,
    })
    expect(wh1.status).toBe(200)
    expect(await wh1.json()).toEqual({
      received: true,
      applied: true,
      balance: 300 + WELCOME_PROMO_COINS,
    })

    // Duplicate webhook is idempotent
    const wh2 = await app.request('/api/billing/webhook', {
      method: 'POST',
      headers: { 'stripe-signature': makeStripeSig(eventPayload, WEBHOOK_SECRET) },
      body: eventPayload,
    })
    expect(wh2.status).toBe(200)
    expect(await wh2.json()).toEqual({
      received: true,
      applied: false,
      balance: 300 + WELCOME_PROMO_COINS,
    })

    // Trying to buy first_topup_29 a second time is rejected (409)
    const coAgain = await app.request('/api/billing/checkout', {
      method: 'POST',
      headers: {
        origin: 'http://localhost:5173',
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ packId: 'first_topup_29', currency: 'thb' }),
    })
    expect(coAgain.status).toBe(409)

    // 3. On-demand Voice Note debits 2 coins and returns real MP3 data URL
    const vnRes = await app.request('/api/rooms/R329/dm/voice-note', {
      method: 'POST',
      headers: {
        origin: 'http://localhost:5173',
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        turnId: 'dm_turn_abc1',
        targetCharacterId: 'gossip-queen',
        text: 'ชู่ว์ เดี๋ยวฉันช่วยยืนยันให้เอง!',
      }),
    })
    expect(vnRes.status).toBe(200)
    const vnJson = (await vnRes.json()) as {
      spent: number
      voiceNoteAudioUrl: string | null
      wallet: { totalBalance: number }
    }
    expect(vnJson.spent).toBe(COIN_COSTS.voiceNote)
    expect(vnJson.voiceNoteAudioUrl).toMatch(/^data:audio\/mpeg;base64,/)
    expect(vnJson.wallet.totalBalance).toBe(300 + WELCOME_PROMO_COINS - COIN_COSTS.voiceNote)
  })

  describe('Security audit hardening (all 6 coin fixes + daily quotas)', () => {
    test('#1 Voice Note pre-checks Soniox mode and refunds exact spent coins if TTS fails', async () => {
      const walletStore = new InMemoryWalletStore()
      // Non-soniox mode must reject 503 WITHOUT debiting
      const mockApp = createApp({
        env: makeEnv({ VOICE_MODE: 'mock' }),
        logger: createLogger('silent'),
        checkPostgres: async () => ({ ok: true, rttMs: 1 }),
        checkRedis: async () => ({ ok: true, rttMs: 1 }),
        authHandler: () => new Response('ok'),
        billing: { walletStore, getAuthUserId: async () => 'auth-user-1' },
      })
      const token = makeToken('p_vn_1', 'R329')
      const blocked = await mockApp.request('/api/rooms/R329/dm/voice-note', {
        method: 'POST',
        headers: {
          origin: 'http://localhost:5173',
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          turnId: 'dm_fail_0',
          targetCharacterId: 'gossip-queen',
          text: 'test',
        }),
      })
      expect(blocked.status).toBe(503)
      expect((await walletStore.getOrInitWallet('auth-user-1')).totalBalance).toBe(
        WELCOME_PROMO_COINS,
      )

      // Soniox TTS HTTP 500 -> debits then auto-refunds exact balance
      const failingTtsApp = createApp({
        env: makeEnv({ VOICE_MODE: 'soniox', SONIOX_API_KEY: 'sx_test' }),
        logger: createLogger('silent'),
        checkPostgres: async () => ({ ok: true, rttMs: 1 }),
        checkRedis: async () => ({ ok: true, rttMs: 1 }),
        authHandler: () => new Response('ok'),
        billing: { walletStore, getAuthUserId: async () => 'auth-user-1' },
        fetchFn: async () => new Response('upstream error', { status: 500 }),
      })
      const failed = await failingTtsApp.request('/api/rooms/R329/dm/voice-note', {
        method: 'POST',
        headers: {
          origin: 'http://localhost:5173',
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          turnId: 'dm_fail_1',
          targetCharacterId: 'gossip-queen',
          text: 'test tts fail',
        }),
      })
      expect(failed.status).toBe(502)
      const body = (await failed.json()) as { spent: number; refunded: boolean }
      expect(body.spent).toBe(0)
      expect(body.refunded).toBe(true)
      expect((await walletStore.getOrInitWallet('auth-user-1')).totalBalance).toBe(
        WELCOME_PROMO_COINS,
      )
    })

    test('#2 Anonymous player:* wallets get 0 welcome/trial coins while auth users use their own wallet', async () => {
      const walletStore = new InMemoryWalletStore()
      const anon = await walletStore.getOrInitWallet('player:anon_guest_1')
      expect(anon.promoBalance).toBe(0)
      expect(anon.aiTrialBalance).toBe(0)
      expect(anon.totalBalance).toBe(0)

      const signedIn = await walletStore.getOrInitWallet('real-user-42')
      expect(signedIn.promoBalance).toBe(WELCOME_PROMO_COINS)
      expect(signedIn.aiTrialBalance).toBe(20)
    })

    test('#3 LiveKit publish token requires balance, caps TTL <=90s, and tracks server metering lease', async () => {
      const walletStore = new InMemoryWalletStore()
      const app = createApp({
        env: makeEnv({
          LIVE_MODE: 'on',
          LIVEKIT_URL: 'wss://demo.livekit.cloud',
          LIVEKIT_API_KEY: 'lk_key',
          LIVEKIT_API_SECRET: 'lk_secret',
        }),
        logger: createLogger('silent'),
        checkPostgres: async () => ({ ok: true, rttMs: 1 }),
        checkRedis: async () => ({ ok: true, rttMs: 1 }),
        authHandler: () => new Response('ok'),
        billing: { walletStore },
      })
      // Anonymous guest with 0 coins cannot publish audio -> 402
      const emptyToken = makeToken('p_broke', 'R329')
      const denied = await app.request('/api/rooms/R329/livekit-token', {
        method: 'POST',
        headers: {
          origin: 'http://localhost:5173',
          authorization: `Bearer ${emptyToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ displayName: 'Broke', canPublishAudio: true }),
      })
      expect(denied.status).toBe(402)

      // Funded player gets short metered TTL <= 90s and an active server lease
      await walletStore.creditCoins({
        userId: 'player:p_funded',
        paidDelta: 20,
        reason: 'test',
        idempotencyKey: 'fund_live_1',
      })
      const fundedToken = makeToken('p_funded', 'R329')
      const granted = await app.request('/api/rooms/R329/livekit-token', {
        method: 'POST',
        headers: {
          origin: 'http://localhost:5173',
          authorization: `Bearer ${fundedToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ displayName: 'Funded', canPublishAudio: true }),
      })
      expect(granted.status).toBe(200)
      const session = (await granted.json()) as { expiresInSeconds: number; canPublish: boolean }
      expect(session.canPublish).toBe(true)
      expect(session.expiresInSeconds).toBeLessThanOrEqual(LIVEKIT_MAX_METERED_TTL_SECONDS)

      const leaseRes = await app.request('/api/rooms/R329/livekit-lease', {
        headers: { authorization: `Bearer ${fundedToken}` },
      })
      expect(leaseRes.status).toBe(200)
      expect(await leaseRes.json()).toEqual({ active: true })
    })

    test('#4 Generic /api/billing/spend rejects dead stage_gen and party_game actions', async () => {
      const walletStore = new InMemoryWalletStore()
      const app = createApp({
        env: makeEnv(),
        logger: createLogger('silent'),
        checkPostgres: async () => ({ ok: true, rttMs: 1 }),
        checkRedis: async () => ({ ok: true, rttMs: 1 }),
        authHandler: () => new Response('ok'),
        billing: { walletStore, getAuthUserId: async () => 'u_clean' },
      })
      for (const action of ['stage_gen', 'party_game']) {
        const res = await app.request('/api/billing/spend', {
          method: 'POST',
          headers: { origin: 'http://localhost:5173', 'content-type': 'application/json' },
          body: JSON.stringify({ action, idempotencyKey: `dead_${action}_1` }),
        })
        expect(res.status).toBe(400)
      }
    })

    test('#6 Promo balance caps at MAX_PROMO_BALANCE and check-ins never extend earlier expiry', async () => {
      const store = new InMemoryWalletStore()
      const t0 = new Date('2026-12-01T10:00:00+07:00')
      const w0 = await store.getOrInitWallet('u_cap', t0)
      const originalExpiry = w0.promoExpiresAt
      expect(originalExpiry).not.toBeNull()

      // Claiming 7 consecutive days (Day 7 includes streak bonus) must NOT extend originalExpiry and must cap at MAX_PROMO_BALANCE
      let last = w0
      for (let d = 0; d < 7; d++) {
        const res = await store.claimDailyCheckin('u_cap', new Date(t0.getTime() + d * 86_400_000))
        last = res.wallet
        expect(last.promoExpiresAt).toBe(originalExpiry)
        expect(last.promoBalance).toBeLessThanOrEqual(MAX_PROMO_BALANCE)
      }
      expect(last.promoBalance).toBe(MAX_PROMO_BALANCE)

      // Exactly at t0 + 7d + 1s, old promo expires (was NOT rolled forward by Day 6 check-in!)
      const expired = await store.getOrInitWallet(
        'u_cap',
        new Date(t0.getTime() + 7 * 86_400_000 + 1000),
      )
      expect(expired.promoBalance).toBe(0)
    })

    test('Opening party rooms is 100% free (no room fee) and Solo AI overflow is usage-based (2 coins)', async () => {
      expect(COIN_COSTS.soloAi).toBe(2)
      const walletStore = new InMemoryWalletStore()
      const rooms = new Map<string, unknown>()
      const app = createApp({
        env: makeEnv(),
        logger: createLogger('silent'),
        checkPostgres: async () => ({ ok: true, rttMs: 1 }),
        checkRedis: async () => ({ ok: true, rttMs: 1 }),
        authHandler: () => new Response('ok'),
        billing: { walletStore, getAuthUserId: async () => 'host-free-1' },
        roomRealtime: {
          store: {
            createRoom: async (snap: { code: string }) => {
              rooms.set(snap.code, snap)
              return true
            },
            getSnapshot: async () => null,
            commitTransition: async () => ({ status: 'not_found' }),
            isPlayerKicked: async () => false,
            kickPlayer: async () => {},
          } as never,
          hub: {} as never,
          roomTokenSecret: ROOM_SECRET,
          getHostSession: async () => ({ userId: 'host-free-1' }),
        },
      })

      // Even at 0 balance, an authenticated host can open 5+ party rooms freely
      await walletStore.spendCoins({
        userId: 'host-free-1',
        amount: WELCOME_PROMO_COINS,
        reason: 'drain',
        idempotencyKey: 'drain_free_host',
      })
      for (let i = 0; i < 5; i++) {
        const res = await app.request('/api/rooms', {
          method: 'POST',
          headers: { origin: 'http://localhost:5173', 'content-type': 'application/json' },
          body: JSON.stringify({ stageId: 'classroom-r301', locale: 'th', mode: 'party' }),
        })
        expect(res.status).toBe(201)
      }
      expect((await walletStore.getOrInitWallet('host-free-1')).totalBalance).toBe(0)
    })

    test('Red-Team: anonymous player:* token gets 401 on checkin, pass-daily, redeem-code, checkout, membership', async () => {
      const walletStore = new InMemoryWalletStore()
      const app = createApp({
        env: makeEnv(),
        logger: createLogger('silent'),
        checkPostgres: async () => ({ ok: true, rttMs: 1 }),
        checkRedis: async () => ({ ok: true, rttMs: 1 }),
        authHandler: () => new Response('ok'),
        billing: { walletStore, getAuthUserId: async () => null },
      })
      const anonHeaders = {
        origin: 'http://localhost:5173',
        authorization: `Bearer ${makeToken('p_anon_farmer', 'R329')}`,
        'content-type': 'application/json',
      }
      const blockedCalls = [
        app.request('/api/billing/daily-checkin', { method: 'POST', headers: anonHeaders }),
        app.request('/api/billing/pass-daily', { method: 'POST', headers: anonHeaders }),
        app.request('/api/billing/redeem-code', {
          method: 'POST',
          headers: anonHeaders,
          body: JSON.stringify({ code: 'R301DEMO' }),
        }),
        app.request('/api/billing/checkout', {
          method: 'POST',
          headers: anonHeaders,
          body: JSON.stringify({ packId: 'first_topup_29', currency: 'thb' }),
        }),
        app.request('/api/billing/membership', { method: 'POST', headers: anonHeaders }),
      ]
      for (const res of await Promise.all(blockedCalls)) {
        expect(res.status).toBe(401)
      }
    })

    test('Red-Team: replaying turnId on Voice Note returns 409 and never synthesizes free TTS', async () => {
      const walletStore = new InMemoryWalletStore()
      let ttsCalls = 0
      const app = createApp({
        env: makeEnv({ VOICE_MODE: 'soniox', SONIOX_API_KEY: 'sx_test' }),
        logger: createLogger('silent'),
        checkPostgres: async () => ({ ok: true, rttMs: 1 }),
        checkRedis: async () => ({ ok: true, rttMs: 1 }),
        authHandler: () => new Response('ok'),
        billing: { walletStore, getAuthUserId: async () => 'auth-vn-replay' },
        fetchFn: async () => {
          ttsCalls += 1
          return new Response(new Uint8Array([0x49, 0x44, 0x33]), {
            status: 200,
            headers: { 'content-type': 'audio/mpeg' },
          })
        },
      })
      const token = makeToken('p_vn_replay', 'R329')
      const headers = {
        origin: 'http://localhost:5173',
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      }

      const first = await app.request('/api/rooms/R329/dm/voice-note', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          turnId: 'turn-same-1',
          targetCharacterId: 'gossip-queen',
          text: 'ข้อความแรก',
        }),
      })
      expect(first.status).toBe(200)
      expect(ttsCalls).toBe(1)

      // Replay same turnId with different text -> 409, NO second TTS call!
      const replay = await app.request('/api/rooms/R329/dm/voice-note', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          turnId: 'turn-same-1',
          targetCharacterId: 'gossip-queen',
          text: 'พยายามสังเคราะห์เสียงฟรีอีกรอบ!',
        }),
      })
      expect(replay.status).toBe(409)
      expect(ttsCalls).toBe(1)
    })

    test('Red-Team: double-tab first_topup_29 webhook only grants x2 once & strict payment_status allowlist', async () => {
      const walletStore = new InMemoryWalletStore()
      const app = createApp({
        env: makeEnv(),
        logger: createLogger('silent'),
        checkPostgres: async () => ({ ok: true, rttMs: 1 }),
        checkRedis: async () => ({ ok: true, rttMs: 1 }),
        authHandler: () => new Response('ok'),
        billing: { walletStore, getAuthUserId: async () => 'auth-race-1' },
      })
      const sendWebhook = async (id: string, type: string, object: Record<string, unknown>) => {
        const body = JSON.stringify({ id, type, data: { object } })
        const res = await app.request('/api/billing/webhook', {
          method: 'POST',
          headers: { 'stripe-signature': makeStripeSig(body, WEBHOOK_SECRET) },
          body,
        })
        return (await res.json()) as { applied: boolean; balance?: number }
      }

      // Unpaid or missing payment_status on checkout.session.completed MUST NOT credit
      const unpaid = await sendWebhook('evt_unpaid_1', 'checkout.session.completed', {
        id: 'cs_unpaid',
        metadata: { user_id: 'auth-race-1', pack_id: 'first_topup_29' },
      })
      expect(unpaid.applied).toBe(false)

      // 1st paid first_topup_29 -> credits 300 (x2) + welcome
      const first = await sendWebhook('evt_ft_1', 'checkout.session.completed', {
        id: 'cs_ft_1',
        payment_status: 'paid',
        metadata: { user_id: 'auth-race-1', pack_id: 'first_topup_29' },
      })
      expect(first).toEqual({
        received: true,
        applied: true,
        balance: 300 + WELCOME_PROMO_COINS,
      })

      // 2nd concurrent tab first_topup_29 (via async_payment_succeeded) -> ONLY baseCoins (150), NOT 300!
      const second = await sendWebhook('evt_ft_2', 'checkout.session.async_payment_succeeded', {
        id: 'cs_ft_2',
        payment_status: 'paid',
        metadata: { user_id: 'auth-race-1', pack_id: 'first_topup_29' },
      })
      expect(second).toEqual({
        received: true,
        applied: true,
        balance: 450 + WELCOME_PROMO_COINS,
      })
    })
  })

  describe('membership', () => {
    const about = { user_id: 'auth_member_1', pack_id: 'pass_99' }
    const HEADERS = { origin: 'http://localhost:5173' }

    function appWith(answers: Record<string, unknown> = {}) {
      const asked: { path: string; method: string; body: URLSearchParams }[] = []
      const walletStore = new InMemoryWalletStore()
      const app = createApp({
        env: makeEnv(),
        logger: createLogger('silent'),
        checkPostgres: async () => ({ ok: true, rttMs: 1 }),
        checkRedis: async () => ({ ok: true, rttMs: 1 }),
        authHandler: () => new Response('ok'),
        billing: { walletStore, getAuthUserId: async () => 'auth_member_1' },
        fetchFn: async (input, init) => {
          const { pathname, searchParams } = new URL(String(input))
          const path = pathname.replace('/v1/', '')
          const method = init?.method ?? 'GET'
          const body = method === 'GET' ? searchParams : new URLSearchParams(String(init?.body))
          asked.push({ path, method, body })
          return Response.json(answers[`${method} ${path}`] ?? { data: [] })
        },
      })
      const tell = async (id: string, type: string, object: unknown) => {
        const body = JSON.stringify({ id, type, data: { object } })
        const headers = { 'stripe-signature': makeStripeSig(body, WEBHOOK_SECRET) }
        const answer = await app.request('/api/billing/webhook', { method: 'POST', headers, body })
        return (await answer.json()) as { applied: boolean }
      }
      return { app, asked, tell, walletStore }
    }
    const invoice = (id: string) => ({ id, parent: { subscription_details: { metadata: about } } })

    test('every paid month gives the coins once, the first one included', async () => {
      const { tell, walletStore } = appWith()
      const before = (await walletStore.getOrInitWallet('auth_member_1')).paidBalance
      const checkout = { id: 'cs_1', payment_status: 'paid', metadata: about }
      expect((await tell('evt_1', 'checkout.session.completed', checkout)).applied).toBe(false)
      expect((await tell('evt_2', 'invoice.paid', invoice('in_1'))).applied).toBe(true)
      expect((await tell('evt_2', 'invoice.paid', invoice('in_1'))).applied).toBe(false)
      const first = await walletStore.getOrInitWallet('auth_member_1')
      expect((await tell('evt_3', 'invoice.paid', invoice('in_2'))).applied).toBe(true)
      const second = await walletStore.getOrInitWallet('auth_member_1')

      expect(first.paidBalance - before).toBeGreaterThanOrEqual(300)
      expect(second.paidBalance - first.paidBalance).toBeGreaterThanOrEqual(300)
      const longer =
        Date.parse(second.passActiveUntil ?? '') - Date.parse(first.passActiveUntil ?? '')
      expect(longer).toBe(31 * 86_400_000)
    })

    test('moving up to the creator plan ends the card, and nobody pays for less', async () => {
      const bought = (pack_id: string) => ({
        id: `in_${pack_id}`,
        parent: { subscription_details: { metadata: { ...about, pack_id } } },
      })
      const { app, asked, tell, walletStore } = appWith({
        'GET subscriptions/search': {
          data: [
            {
              id: 'sub_new',
              customer: 'c',
              status: 'active',
              metadata: { pack_id: 'creator_299' },
            },
            { id: 'sub_card', customer: 'c', status: 'active', metadata: { pack_id: 'pass_99' } },
          ],
        },
        'DELETE subscriptions/sub_card': { id: 'sub_card' },
        'POST checkout/sessions': { id: 'cs_1', url: 'https://checkout.stripe.com/1' },
      })
      const buy = async (packId: string) => {
        const answer = await app.request('/api/billing/checkout', {
          method: 'POST',
          headers: { ...HEADERS, 'content-type': 'application/json' },
          body: JSON.stringify({ packId, currency: 'thb' }),
        })
        return answer.status
      }
      await tell('evt_1', 'invoice.paid', bought('pass_99'))
      expect(asked).toEqual([])
      expect([await buy('pass_99'), await buy('creator_299')]).toEqual([409, 200])

      await tell('evt_2', 'invoice.paid', bought('creator_299'))
      expect(asked.filter(({ method }) => method === 'DELETE')).toMatchObject([
        { path: 'subscriptions/sub_card' },
      ])
      expect([await buy('pass_99'), await buy('creator_299'), await buy('mic_39')]).toEqual([
        409, 409, 200,
      ])
      const wallet = await walletStore.getOrInitWallet('auth_member_1')
      expect(planOf(wallet)).toBe('creator')
      expect(wallet.passActiveUntil).not.toBeNull()
    })

    test('a member gets to the page where they can cancel', async () => {
      const { app, asked } = appWith({
        'GET subscriptions/search': {
          data: [
            { id: 'sub_old', customer: 'cus_old', status: 'canceled' },
            { id: 'sub_1', customer: 'cus_1', status: 'active' },
          ],
        },
        'POST billing_portal/configurations': { id: 'bpc_1' },
        'POST billing_portal/sessions': { url: 'https://billing.stripe.com/p/session/1' },
      })
      const answer = await app.request('/api/billing/membership', {
        method: 'POST',
        headers: HEADERS,
      })
      expect(await answer.json()).toEqual({ url: 'https://billing.stripe.com/p/session/1' })
      const settings = asked.find(({ method, path }) => method === 'POST' && /config/.test(path))
      expect(settings?.body.get('features[subscription_cancel][enabled]')).toBe('true')
      expect(asked.at(-1)?.body.get('customer')).toBe('cus_1')
    })

    test('there is no such page without a membership', async () => {
      const { app } = appWith()
      const answer = await app.request('/api/billing/membership', {
        method: 'POST',
        headers: HEADERS,
      })
      expect(answer.status).toBe(404)
    })
  })
})
