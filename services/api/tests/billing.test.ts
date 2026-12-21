import { createHmac } from 'node:crypto'
import { describe, expect, test } from 'vitest'
import { createApp } from '../src/app.ts'
import {
  COIN_COSTS,
  DAILY_CHECKIN_COINS,
  DAY7_STREAK_BONUS_COINS,
  getCoinPack,
  InMemoryWalletStore,
  resolveCheckoutPaymentMethods,
  verifyStripeWebhookSignature,
  WELCOME_PROMO_COINS,
} from '../src/domain/billing.ts'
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
    STRIPE_PRICE_FIRST_29: 'price_first_29',
    STRIPE_PRICE_MIC_39: 'price_mic_39',
    STRIPE_PRICE_SMOOTH_79: 'price_smooth_79',
    STRIPE_PRICE_LEGEND_149: 'price_legend_149',
    STRIPE_PRICE_SHOWRUNNER_299: 'price_showrunner_299',
    STRIPE_PRICE_MOGUL_599: 'price_mogul_599',
    STRIPE_PRICE_PASS_99: 'price_pass_99',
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
    expect(expiredSnap.vip.perks.voiceNoteCost).toBe(2)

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

  test('wallet grants 100 welcome promo coins, drains promo before paid, expires promo at 7d, never expires paid', async () => {
    const store = new InMemoryWalletStore()
    const t0 = new Date('2026-12-21T03:00:00+07:00')

    const w0 = await store.getOrInitWallet('u1', t0)
    expect(w0.promoBalance).toBe(WELCOME_PROMO_COINS)
    expect(w0.paidBalance).toBe(0)
    expect(w0.liveMinutesRemaining).toBe(10)

    await store.creditCoins(
      { userId: 'u1', paidDelta: 500, reason: 'stripe:party_89', idempotencyKey: 'evt_1' },
      t0,
    )
    // Spend 120 -> takes 100 from promo first, then 20 from paid
    const s1 = await store.spendCoins(
      { userId: 'u1', amount: 120, reason: 'live_voice', idempotencyKey: 'tick_1' },
      t0,
    )
    expect(s1.ok).toBe(true)
    expect(s1.wallet.promoBalance).toBe(0)
    expect(s1.wallet.paidBalance).toBe(480)

    // Duplicate idempotencyKey does NOT double-spend
    const s1Dup = await store.spendCoins(
      { userId: 'u1', amount: 120, reason: 'live_voice', idempotencyKey: 'tick_1' },
      t0,
    )
    expect(s1Dup.alreadyProcessed).toBe(true)
    expect(s1Dup.wallet.paidBalance).toBe(480)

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

    // After 8 days of inactivity, promo expires to 0 while paidBalance stays 480 forever
    const tExpired = new Date(t0.getTime() + 15 * 86_400_000)
    const afterExp = await store.getOrInitWallet('u1', tExpired)
    expect(afterExp.promoBalance).toBe(0)
    expect(afterExp.paidBalance).toBe(480)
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
      billing: { walletStore },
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
    expect(capturedBody).toContain('payment_method_types%5B0%5D=promptpay')
    expect(capturedBody).not.toContain('card')

    // 2. Stripe Webhook delivers checkout.session.completed (no Origin header!)
    const eventPayload = JSON.stringify({
      id: 'evt_topup_001',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_test_123',
          payment_status: 'paid',
          client_reference_id: 'player:p_coin_1',
          metadata: {
            user_id: 'player:p_coin_1',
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
    expect(await wh1.json()).toEqual({ received: true, applied: true, balance: 400 })

    // Duplicate webhook is idempotent (applied: false, balance stays 400!)
    const wh2 = await app.request('/api/billing/webhook', {
      method: 'POST',
      headers: { 'stripe-signature': makeStripeSig(eventPayload, WEBHOOK_SECRET) },
      body: eventPayload,
    })
    expect(wh2.status).toBe(200)
    expect(await wh2.json()).toEqual({ received: true, applied: false, balance: 400 })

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
    expect(vnJson.wallet.totalBalance).toBe(398)
  })
})
