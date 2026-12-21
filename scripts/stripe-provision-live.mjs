#!/usr/bin/env node
/**
 * Provision Excuse Podium's 7 multi-currency (THB + USD) Coin Packs & Front-Row Pass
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
    name: 'Excuse Podium — Backstage Pass x2 (300 Coins)',
    description:
      'First-time welcome bonus: 300 Coins (30 min Live Voice, never expires). Limit 1 per account.',
    thbAmount: 2900,
    usdAmount: 99,
    coins: 300,
    vipPoints: 29,
    recurring: false,
    firstTimeOnly: true,
    promptpayOnly: true,
  },
  {
    envKey: 'STRIPE_PRICE_MIC_39',
    packId: 'mic_39',
    name: 'Excuse Podium — Mic Check (200 Coins)',
    description: '200 Coins (~20 min Live Voice, never expires) + 39 VIP Points.',
    thbAmount: 3900,
    usdAmount: 129,
    coins: 200,
    vipPoints: 39,
    recurring: false,
    firstTimeOnly: false,
    promptpayOnly: true,
  },
  {
    envKey: 'STRIPE_PRICE_SMOOTH_79',
    packId: 'smooth_79',
    name: 'Excuse Podium — Smooth Talker (440 Coins · +10%)',
    description:
      '440 Coins (400 + 40 bonus, ~44 min Live Voice) + 79 VIP Points (Unlocks Lv.1 Bronze Mic).',
    thbAmount: 7900,
    usdAmount: 249,
    coins: 440,
    vipPoints: 79,
    recurring: false,
    firstTimeOnly: false,
    promptpayOnly: true,
  },
  {
    envKey: 'STRIPE_PRICE_LEGEND_149',
    packId: 'legend_149',
    name: 'Excuse Podium — Stage Legend (950 Coins · +25%)',
    description:
      'Most Popular! 950 Coins (760 + 190 bonus, ~95 min Live Voice) + 149 VIP Points (Unlocks Lv.2 Silver Stage).',
    thbAmount: 14900,
    usdAmount: 499,
    coins: 950,
    vipPoints: 149,
    recurring: false,
    firstTimeOnly: false,
    promptpayOnly: false,
  },
  {
    envKey: 'STRIPE_PRICE_SHOWRUNNER_299',
    packId: 'showrunner_299',
    name: 'Excuse Podium — Showrunner (2,150 Coins · +40%)',
    description:
      '2,150 Coins (1,530 + 620 bonus, ~3.5 hr Live Voice) + 299 VIP Points (Unlocks Lv.3 Gold Podium + 1 Free Voice Clone).',
    thbAmount: 29900,
    usdAmount: 999,
    coins: 2150,
    vipPoints: 299,
    recurring: false,
    firstTimeOnly: false,
    promptpayOnly: false,
  },
  {
    envKey: 'STRIPE_PRICE_MOGUL_599',
    packId: 'mogul_599',
    name: 'Excuse Podium — Prime-Time Icon (4,750 Coins · +55%)',
    description:
      'Best Value! 4,750 Coins (3,060 + 1,690 bonus, ~8 hr Live Voice) + 599 VIP Points (Unlocks Lv.4 Platinum Star).',
    thbAmount: 59900,
    usdAmount: 1999,
    coins: 4750,
    vipPoints: 599,
    recurring: false,
    firstTimeOnly: false,
    promptpayOnly: false,
  },
  {
    envKey: 'STRIPE_PRICE_PASS_99',
    packId: 'pass_99',
    name: 'Excuse Podium — Front-Row Pass (Monthly)',
    description:
      '300 Coins instant + 15 Coins daily login bonus (up to 750 Coins/mo) + 30-day Active VIP + 99 VIP Points.',
    thbAmount: 9900,
    usdAmount: 349,
    coins: 300,
    vipPoints: 99,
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
      `[DRY-RUN] Would create ${p.packId}: ${p.thbAmount / 100} THB / $${(p.usdAmount / 100).toFixed(2)} USD (${p.coins} coins${p.recurring ? ' instant + daily' : ''})`,
    )
    continue
  }

  const prod = await stripeRequest('POST', '/products', {
    name: p.name,
    description: p.description,
    'metadata[app]': 'excuse-podium',
    'metadata[pack_id]': p.packId,
    'metadata[coins]': String(p.coins),
    'metadata[vip_points]': String(p.vipPoints),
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
    'metadata[vip_points]': String(p.vipPoints),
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
  console.log('\n# Env vars:')
  for (const line of envOut) console.log(line)
}
