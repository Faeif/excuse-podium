import type { CoinEventKind, PlanId } from '@ep/contracts'
import type { WalletLedgerEntry, WalletSnapshot } from './billing.ts'

/** Buying coins gives a rank for a while, but only the monthly card makes a member. */
export const planOf = ({ passActiveUntil }: Pick<WalletSnapshot, 'passActiveUntil'>): PlanId =>
  passActiveUntil ? 'member' : 'free'

const KINDS: readonly [prefix: string, kind: CoinEventKind][] = [
  ['stripe:pass_', 'membership'],
  ['stripe:', 'topup'],
  ['daily_checkin', 'checkin'],
  ['pass_daily', 'member-day'],
  ['welcome', 'gift'],
  ['promo_code:', 'gift'],
  ['vip_rank_up:', 'gift'],
  ['story_chat', 'story-ai'],
  ['picture', 'picture-ai'],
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
