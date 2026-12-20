#!/usr/bin/env node
/**
 * Provision Excuse Podium's 5 multi-currency (THB + USD) Coin Packs & Podium Pass
 * on ANY Stripe account (Test Sandbox OR Live Production).
 *
 * Safety:
 * - Dry-run by default. Pass `--apply` to actually create Stripe products & prices.
 * - Never prints STRIPE_SECRET_KEY to stdout.
 * - Idempotent: looks up existing active products by `metadata.pack_id` before creating.
 *
 * Usage:
 *   STRIPE_SECRET_KEY=sk_live_... node scripts/stripe-provision-live.mjs           # dry-run
 *   STRIPE_SECRET_KEY=sk_live_... node scripts/stripe-provision-live.mjs --apply   # create/sync
 */

const PACKS = [
  {
    envKey: 'STRIPE_PRICE_FIRST_29',
    packId: 'first_topup_29',
    name: 'Excuse Podium — First Top-up x2 (300 Coins)',
    description:
      'First-time welcome bonus: 300 Coins (30 min Live Voice, never expires). Limit 1 per account.',
    thbAmount: 2900,
    usdAmount: 99,
    coins: 300,
    recurring: false,
    firstTimeOnly: true,
    promptpayOnly: true,
  },
  {
    envKey: 'STRIPE_PRICE_STARTER_29',
    packId: 'starter_29',
    name: 'Excuse Podium — Starter Pack (150 Coins)',
    description: '150 Coins (15 min Live Voice, never expires).',
    thbAmount: 2900,
    usdAmount: 149,
    coins: 150,
    recurring: false,
    firstTimeOnly: false,
    promptpayOnly: true,
  },
  {
    envKey: 'STRIPE_PRICE_PARTY_89',
    packId: 'party_89',
    name: 'Excuse Podium — Party Pack (500 Coins)',
    description: 'Most popular! 500 Coins (50 min Live Voice, +11% bonus, never expires).',
    thbAmount: 8900,
    usdAmount: 299,
    coins: 500,
    recurring: false,
    firstTimeOnly: false,
    promptpayOnly: false,
  },
  {
    envKey: 'STRIPE_PRICE_DRAMA_199',
    packId: 'drama_199',
    name: 'Excuse Podium — Drama King Pack (1,200 Coins)',
    description: '1,200 Coins (2 hours Live Voice, +20% bonus, never expires).',
    thbAmount: 19900,
    usdAmount: 599,
    coins: 1200,
    recurring: false,
    firstTimeOnly: false,
    promptpayOnly: false,
  },
  {
    envKey: 'STRIPE_PRICE_PASS_129',
    packId: 'podium_pass_129',
    name: 'Excuse Podium — Podium Pass (Monthly)',
    description:
      '800 Coins/month (80 min Live Voice) + 1 Free Voice Clone/month + Long-Term Memory.',
    thbAmount: 12900,
    usdAmount: 399,
    coins: 800,
    recurring: true,
    firstTimeOnly: false,
    promptpayOnly: false,
  },
]

const apply = process.argv.includes('--apply')
const secretKey = (process.env.STRIPE_SECRET_KEY ?? '').trim()

if (!secretKey) {
  console.error('Error: STRIPE_SECRET_KEY env var is required.')
  process.exit(1)
}

const modeLabel = secretKey.startsWith('sk_live_')
  ? 'LIVE PRODUCTION (real money)'
  : secretKey.startsWith('sk_test_')
    ? 'TEST / SANDBOX'
    : 'UNKNOWN KEY FORMAT'

console.log(`Mode: ${modeLabel} | Dry-run: ${!apply}`)

/**
 * @param {string} method
 * @param {string} path
 * @param {Record<string, string>} [bodyObj]
 */
async function stripeRequest(method, path, bodyObj) {
  /** @type {Record<string, string>} */
  const headers = { Authorization: `Bearer ${secretKey}` }
  let body
  if (bodyObj) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded'
    body = new URLSearchParams(bodyObj).toString()
  }
  const res = await fetch(`https://api.stripe.com/v1${path}`, { method, headers, body })
  const json = await res.json()
  if (!res.ok) {
    throw new Error(
      `Stripe ${method} ${path} failed (${res.status}): ${json?.error?.message ?? 'unknown'}`,
    )
  }
  return json
}

const existingProducts = await stripeRequest('GET', '/products?active=true&limit=100')
const byPackId = new Map()
for (const prod of existingProducts.data ?? []) {
  if (prod.metadata?.app === 'excuse-podium' && prod.metadata?.pack_id) {
    byPackId.set(prod.metadata.pack_id, prod)
  }
}

const envOut = []

for (const p of PACKS) {
  const existing = byPackId.get(p.packId)
  if (existing?.default_price) {
    console.log(`[EXISTS] ${p.packId}: prod=${existing.id} price=${existing.default_price}`)
    envOut.push(`${p.envKey}=${existing.default_price}`)
    continue
  }

  if (!apply) {
    console.log(
      `[DRY-RUN] Would create ${p.packId}: ${p.thbAmount / 100} THB / $${(p.usdAmount / 100).toFixed(2)} USD (${p.coins} coins${p.recurring ? '/mo' : ''})`,
    )
    continue
  }

  const prod = await stripeRequest('POST', '/products', {
    name: p.name,
    description: p.description,
    'metadata[app]': 'excuse-podium',
    'metadata[pack_id]': p.packId,
    'metadata[coins]': String(p.coins),
    'metadata[first_time_only]': String(p.firstTimeOnly),
    'metadata[promptpay_only]': String(p.promptpayOnly),
  })

  /** @type {Record<string, string>} */
  const priceBody = {
    product: prod.id,
    currency: 'thb',
    unit_amount: String(p.thbAmount),
    'currency_options[usd][unit_amount]': String(p.usdAmount),
    'metadata[pack_id]': p.packId,
    'metadata[coins]': String(p.coins),
  }
  if (p.recurring) {
    priceBody['recurring[interval]'] = 'month'
  }
  const price = await stripeRequest('POST', '/prices', priceBody)
  await stripeRequest('POST', `/products/${prod.id}`, { default_price: price.id })

  console.log(`[CREATED] ${p.packId}: prod=${prod.id} price=${price.id}`)
  envOut.push(`${p.envKey}=${price.id}`)
}

if (envOut.length > 0) {
  console.log('\n# Paste into production env:')
  for (const line of envOut) console.log(line)
}
