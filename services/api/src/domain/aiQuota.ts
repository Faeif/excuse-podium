import type { UserDailyQuotaStore } from '../adapters/dailyQuotas.ts'
import { COIN_COSTS, FREE_SOLO_AI_TURNS_PER_DAY, type WalletStore } from './billing.ts'

export interface AiTurnBillingOutcome {
  allowed: boolean
  usedFreeSlot: boolean
  coinsSpent: number
  freeRemaining: number
  balance: number
  unlimited: boolean
}

/**
 * Single source of truth for metering AI dialogue turns across Solo AI and Character Inbox.
 * Pass/Creator subscribers play unlimited; otherwise consumes 1 shared daily free turn
 * (`FREE_SOLO_AI_TURNS_PER_DAY`) before charging `COIN_COSTS.soloAi` coins.
 */
export async function consumeAiChatTurn(params: {
  userId: string
  requestId: string
  refId: string
  channel: 'solo_ai' | 'inbox_ai'
  walletStore?: WalletStore | undefined
  userQuotas?: UserDailyQuotaStore | undefined
}): Promise<AiTurnBillingOutcome> {
  const { userId, requestId, refId, channel, walletStore, userQuotas } = params
  if (!walletStore || !userQuotas) {
    return {
      allowed: true,
      usedFreeSlot: true,
      coinsSpent: 0,
      freeRemaining: FREE_SOLO_AI_TURNS_PER_DAY,
      balance: 0,
      unlimited: false,
    }
  }

  const wallet = await walletStore.getOrInitWallet(userId)
  const unlimited = wallet.passActiveUntil !== null || wallet.creatorActiveUntil !== null
  if (unlimited) {
    return {
      allowed: true,
      usedFreeSlot: false,
      coinsSpent: 0,
      freeRemaining: FREE_SOLO_AI_TURNS_PER_DAY,
      balance: wallet.totalBalance,
      unlimited: true,
    }
  }

  const freeSlot = await userQuotas.consumeFreeSlot(userId, 'solo_ai', FREE_SOLO_AI_TURNS_PER_DAY)
  const usedNow = await userQuotas.usedToday(userId, 'solo_ai')
  const freeRemaining = Math.max(0, FREE_SOLO_AI_TURNS_PER_DAY - usedNow)
  if (freeSlot) {
    return {
      allowed: true,
      usedFreeSlot: true,
      coinsSpent: 0,
      freeRemaining,
      balance: wallet.totalBalance,
      unlimited: false,
    }
  }

  const spend = await walletStore.spendCoins({
    userId,
    amount: COIN_COSTS.soloAi,
    reason: 'solo_ai',
    idempotencyKey: `${channel}:${userId}:${requestId}`,
    refId,
  })
  if (!spend.ok) {
    return {
      allowed: false,
      usedFreeSlot: false,
      coinsSpent: 0,
      freeRemaining: 0,
      balance: spend.wallet.totalBalance,
      unlimited: false,
    }
  }

  return {
    allowed: true,
    usedFreeSlot: false,
    coinsSpent: COIN_COSTS.soloAi,
    freeRemaining: 0,
    balance: spend.wallet.totalBalance,
    unlimited: false,
  }
}

/** Reads current shared AI chat quota & balance for non-intrusive composer status display. */
export async function readAiChatQuota(params: {
  userId: string
  walletStore?: WalletStore | undefined
  userQuotas?: UserDailyQuotaStore | undefined
}) {
  const { userId, walletStore, userQuotas } = params
  if (!walletStore || !userQuotas) return undefined
  const [wallet, freeUsed] = await Promise.all([
    walletStore.getOrInitWallet(userId),
    userQuotas.usedToday(userId, 'solo_ai'),
  ])
  const unlimited = wallet.passActiveUntil !== null || wallet.creatorActiveUntil !== null
  return {
    freeUsed: Math.min(FREE_SOLO_AI_TURNS_PER_DAY, freeUsed),
    freeLimit: FREE_SOLO_AI_TURNS_PER_DAY,
    costPerTurn: COIN_COSTS.soloAi,
    unlimited,
    balance: wallet.totalBalance,
  }
}
