import { z } from 'zod'
import type { BillingCurrency, CoinPackSpec, PackId } from '../domain/billing.ts'

const TIMEOUT_MS = 10_000
const CENTS = 100
const API = 'https://api.stripe.com/v1/'

export interface StripeAccess {
  secretKey: string
  fetchFn?: typeof fetch
}

async function stripe<Answer>(
  { secretKey, fetchFn = fetch }: StripeAccess,
  answer: z.ZodType<Answer>,
  method: 'GET' | 'POST' | 'DELETE',
  path: string,
  { params = {}, once }: { params?: Record<string, string>; once?: string } = {},
): Promise<Answer> {
  const form = new URLSearchParams(params).toString()
  const response = await fetchFn(`${API}${path}${method === 'GET' && form ? `?${form}` : ''}`, {
    method,
    headers: {
      Authorization: `Bearer ${secretKey}`,
      ...(method === 'POST' && { 'Content-Type': 'application/x-www-form-urlencoded' }),
      ...(once && { 'Idempotency-Key': once }),
    },
    ...(method === 'POST' && { body: form }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!response.ok) {
    const why = (await response.text().catch(() => '')).slice(0, 200)
    throw new Error(`stripe ${method} ${path} failed (${response.status}): ${why}`)
  }
  return answer.parse(await response.json())
}

const List = z.object({ data: z.array(z.object({ id: z.string() })) })
const Page = z.object({ url: z.url() })

interface Order {
  pack: CoinPackSpec
  /** What the buyer reads on the payment page and on the receipt. */
  name: string
  currency: BillingCurrency
  userId: string
  successUrl: string
  cancelUrl: string
  once?: string
}

/** The price goes along with the order, so what is paid is always what our shop showed. */
export async function createCheckout(access: StripeAccess, order: Order) {
  const { pack, currency, userId } = order
  const isMonthly = pack.mode === 'subscription'
  const amount = currency === 'thb' ? pack.thbAmount : pack.usdAmount
  const about = { user_id: userId, pack_id: pack.id }
  const params: Record<string, string> = {
    mode: pack.mode,
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': currency,
    'line_items[0][price_data][unit_amount]': String(Math.round(amount * CENTS)),
    'line_items[0][price_data][product_data][name]': order.name,
    ...(isMonthly && { 'line_items[0][price_data][recurring][interval]': 'month' }),
    success_url: order.successUrl,
    cancel_url: order.cancelUrl,
    client_reference_id: userId,
  }
  // Stripe 2026-12+ removed `payment_method_types` from Checkout Sessions in favor of Dashboard
  // Dynamic Payment Methods (automatically presents PromptPay/Card for THB and Card for USD).
  for (const [key, value] of Object.entries(about)) {
    params[`metadata[${key}]`] = value
    if (isMonthly) params[`subscription_data[metadata][${key}]`] = value
  }
  return stripe(access, Page.extend({ id: z.string() }), 'POST', 'checkout/sessions', {
    params,
    once: order.once,
  })
}

const Memberships = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      customer: z.string(),
      status: z.string(),
      metadata: z.object({ pack_id: z.string().optional() }).optional(),
    }),
  ),
})
const ENDED = ['canceled', 'incomplete_expired']

/** Newest first, without the ones that ended. */
async function membershipsOf(access: StripeAccess, userId: string) {
  // It goes into a search text, where a quote would change the question.
  if (!/^[\w:-]+$/.test(userId)) return []
  const { data } = await stripe(access, Memberships, 'GET', 'subscriptions/search', {
    params: { query: `metadata['user_id']:'${userId}'` },
  })
  return data.filter(({ status }) => !ENDED.includes(status))
}

/** Stripe's own page for cards, receipts and cancelling. Nothing for somebody without a membership. */
export async function openMembershipPage(
  access: StripeAccess,
  userId: string,
  returnUrl: string,
): Promise<string | null> {
  const [membership] = await membershipsOf(access, userId)
  if (!membership) return null
  const known = await stripe(access, List, 'GET', 'billing_portal/configurations', {
    params: { active: 'true', limit: '1' },
  })
  const configuration =
    known.data[0] ??
    (await stripe(access, z.object({ id: z.string() }), 'POST', 'billing_portal/configurations', {
      params: {
        'features[invoice_history][enabled]': 'true',
        'features[payment_method_update][enabled]': 'true',
        'features[subscription_cancel][enabled]': 'true',
        'features[subscription_cancel][mode]': 'at_period_end',
      },
    }))
  const { url } = await stripe(access, Page, 'POST', 'billing_portal/sessions', {
    params: {
      customer: membership.customer,
      configuration: configuration.id,
      return_url: returnUrl,
    },
  })
  return url
}

/** For somebody who deletes their account or moves to another plan: only that one is charged after. */
export async function endMemberships(
  access: StripeAccess,
  userId: string,
  except?: PackId,
): Promise<void> {
  const open = await membershipsOf(access, userId)
  const ending = open.filter(({ metadata }) => !except || metadata?.pack_id !== except)
  for (const { id } of ending)
    await stripe(access, z.object({ id: z.string() }), 'DELETE', `subscriptions/${id}`)
}
