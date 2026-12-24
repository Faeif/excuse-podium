import { type CoinEventKind, PlanId } from '@ep/contracts'
import type { PackId, WalletLedgerEntry, WalletSnapshot } from './billing.ts'

type Paid = Pick<WalletSnapshot, 'passActiveUntil' | 'creatorActiveUntil'>

/** Buying coins gives a rank for a while, but only what is paid every month is a plan. */
export function planOf({ passActiveUntil, creatorActiveUntil }: Paid): PlanId {
  if (creatorActiveUntil) return 'creator'
  return passActiveUntil ? 'member' : 'free'
}

const MONTHLY: Partial<Record<PackId, PlanId>> = { pass_99: 'member', creator_299: 'creator' }

/** Nobody pays twice for what they have, or for less than that. */
export function isStepUp(wallet: Paid, pack: PackId): boolean {
  const wanted = MONTHLY[pack]
  const rank = (plan: PlanId) => PlanId.options.indexOf(plan)
  return !wanted || rank(wanted) > rank(planOf(wallet))
}

const KINDS: readonly [prefix: string, kind: CoinEventKind][] = [
  ['stripe:pass_', 'membership'],
  ['stripe:creator_', 'membership'],
  ['stripe:', 'topup'],
  ['daily_checkin', 'checkin'],
  ['pass_daily', 'member-day'],
  ['welcome', 'gift'],
  ['promo_code:', 'gift'],
  ['vip_rank_up:', 'gift'],
  ['story_chat', 'story-ai'],
  ['picture', 'picture-ai'],
  ['clip', 'clip-ai'],
  ['live_voice', 'voice'],
  ['voice_', 'voice'],
]

export function coinEvent({
  id,
  reason,
  createdAt,
  deltaPaid,
  deltaPromo,
  deltaAiTrial = 0,
}: WalletLedgerEntry) {
  return {
    id,
    at: createdAt,
    kind: KINDS.find(([prefix]) => reason.startsWith(prefix))?.[1] ?? ('other' as const),
    coins: deltaPaid + deltaPromo + deltaAiTrial,
  }
}
