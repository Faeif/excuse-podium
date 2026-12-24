import { normalizeLocale } from '@ep/i18n'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  type BillingCurrency,
  type BillingErrorCode,
  CatalogResponse,
  CheckoutResponse,
  DailyCheckinResponse,
  type PackId,
  PassDailyResponse,
  WalletResponse,
  type WalletView,
} from '../lib/billing.ts'
import {
  normalizePromoCode,
  RedeemCodeResponse,
  RedeemConflictResponse,
} from '../lib/storyFormat.ts'

const FETCH_TIMEOUT_MS = 8_000
// Stripe webhook can land a few seconds after the redirect back; refetch once so new coins show up.
const TOPUP_REFETCH_DELAY_MS = 3_000

const COINS_SPENT = 'ep:coins-spent'
/** Has every balance on the page counted again. */
export const noteCoinsSpent = () => window.dispatchEvent(new Event(COINS_SPENT))

export interface CoinWalletParams {
  enabled: boolean
  playerToken: string | null
  apiBase: string
  defaultCurrency: BillingCurrency
}

export type PromoRedeemResult =
  | { status: 'redeemed'; coinsAwarded: number }
  | { status: 'invalid' | 'already_redeemed' | 'exhausted' | 'unauthorized' | 'rate_limited' }
  | { status: 'error' }

function authHeaders(token: string | null): Record<string, string> {
  return token
    ? { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
    : { 'Content-Type': 'application/json' }
}

function readTopupSuccessFlag(): boolean {
  if (typeof window === 'undefined') return false
  return new URLSearchParams(window.location.search).get('topup') === 'success'
}

/** Current URL minus Stripe's `topup`/`pack` and secret `token` params (kept in sessionStorage). */
export function buildCheckoutReturnPath(pathname: string, search: string): string {
  const qs = new URLSearchParams(search)
  qs.delete('topup')
  qs.delete('pack')
  qs.delete('token')
  const rest = qs.toString()
  return rest ? `${pathname}?${rest}` : pathname
}

export function useCoinWallet(params: CoinWalletParams) {
  const { enabled, playerToken, apiBase } = params
  const { i18n } = useTranslation()
  const [wallet, setWallet] = useState<WalletView | null>(null)
  const [walletUnauthorized, setWalletUnauthorized] = useState(false)
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null)
  const [currency, setCurrency] = useState<BillingCurrency>(params.defaultCurrency)
  const [coinShopOpen, setCoinShopOpen] = useState(false)
  const [billingError, setBillingError] = useState<BillingErrorCode | null>(null)
  const [isClaimingDaily, setIsClaimingDaily] = useState(false)
  const [isClaimingPassDaily, setIsClaimingPassDaily] = useState(false)
  const [checkoutPackId, setCheckoutPackId] = useState<PackId | null>(null)
  const [topupSucceeded, setTopupSucceeded] = useState(readTopupSuccessFlag)
  const [promoModalOpen, setPromoModalOpen] = useState(false)
  const [vipModalOpen, setVipModalOpen] = useState(false)

  const refreshWallet = useCallback(async () => {
    try {
      const res = await fetch(`${apiBase}/api/billing/wallet`, {
        headers: authHeaders(playerToken),
        credentials: 'include',
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      })
      if (res.status === 401) {
        setWallet(null)
        setWalletUnauthorized(true)
        return
      }
      if (!res.ok) throw new Error(`wallet ${res.status}`)
      setWalletUnauthorized(false)
      setWallet(WalletResponse.parse(await res.json()).wallet)
    } catch {
      if (playerToken) setBillingError('load')
    }
  }, [apiBase, playerToken])

  useEffect(() => {
    if (!enabled) return
    const recount = () => void refreshWallet()
    window.addEventListener(COINS_SPENT, recount)
    return () => window.removeEventListener(COINS_SPENT, recount)
  }, [enabled, refreshWallet])

  useEffect(() => {
    if (!enabled) return
    void refreshWallet()
    if (!topupSucceeded) return
    const timer = window.setTimeout(() => void refreshWallet(), TOPUP_REFETCH_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [enabled, refreshWallet, topupSucceeded])

  useEffect(() => {
    if (!enabled) return
    let active = true
    fetch(`${apiBase}/api/billing/catalog?currency=${currency}`, {
      headers: authHeaders(playerToken),
      credentials: 'include',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`catalog ${res.status}`)
        const parsed = CatalogResponse.parse(await res.json())
        if (active) setCatalog(parsed)
      })
      .catch(() => {
        if (active) setBillingError('load')
      })
    return () => {
      active = false
    }
  }, [enabled, apiBase, playerToken, currency])

  const dismissTopupSuccess = useCallback(() => {
    setTopupSucceeded(false)
    if (typeof window === 'undefined') return
    const clean = buildCheckoutReturnPath(window.location.pathname, window.location.search)
    window.history.replaceState(window.history.state, '', clean)
  }, [])

  const claimDailyCheckin = useCallback(async () => {
    setIsClaimingDaily(true)
    setBillingError(null)
    try {
      const res = await fetch(`${apiBase}/api/billing/daily-checkin`, {
        method: 'POST',
        headers: authHeaders(playerToken),
        credentials: 'include',
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      })
      if (res.status === 401) {
        setWalletUnauthorized(true)
        setBillingError('unauthorized')
        return
      }
      if (!res.ok) throw new Error(`checkin ${res.status}`)
      setWallet(DailyCheckinResponse.parse(await res.json()).wallet)
    } catch {
      setBillingError('checkin')
    } finally {
      setIsClaimingDaily(false)
    }
  }, [apiBase, playerToken])

  const claimPassDaily = useCallback(async () => {
    setIsClaimingPassDaily(true)
    setBillingError(null)
    try {
      const res = await fetch(`${apiBase}/api/billing/pass-daily`, {
        method: 'POST',
        headers: authHeaders(playerToken),
        credentials: 'include',
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      })
      if (res.status === 401) {
        setWalletUnauthorized(true)
        setBillingError('unauthorized')
        return
      }
      if (!res.ok) throw new Error(`pass-daily ${res.status}`)
      setWallet(PassDailyResponse.parse(await res.json()).wallet)
    } catch {
      setBillingError('checkin')
    } finally {
      setIsClaimingPassDaily(false)
    }
  }, [apiBase, playerToken])

  const startCheckout = useCallback(
    async (packId: PackId, checkoutCurrency: BillingCurrency) => {
      setCheckoutPackId(packId)
      setBillingError(null)
      try {
        const res = await fetch(`${apiBase}/api/billing/checkout`, {
          method: 'POST',
          headers: { ...authHeaders(playerToken), 'X-Idempotency-Key': crypto.randomUUID() },
          credentials: 'include',
          body: JSON.stringify({
            packId,
            currency: checkoutCurrency,
            locale: normalizeLocale(i18n.language),
            returnPath: buildCheckoutReturnPath(window.location.pathname, window.location.search),
          }),
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        })
        if (res.status === 401) {
          setWalletUnauthorized(true)
          setBillingError('unauthorized')
          setCheckoutPackId(null)
          return
        }
        if (!res.ok) throw new Error(`checkout ${res.status}`)
        window.location.assign(CheckoutResponse.parse(await res.json()).checkoutUrl)
      } catch {
        setBillingError('checkout')
        setCheckoutPackId(null)
      }
    },
    [apiBase, playerToken, i18n],
  )

  const redeemPromoCode = useCallback(
    async (rawCode: string): Promise<PromoRedeemResult> => {
      const code = normalizePromoCode(rawCode)
      if (code.length < 2) return { status: 'invalid' }
      try {
        const res = await fetch(`${apiBase}/api/billing/redeem-code`, {
          method: 'POST',
          headers: authHeaders(playerToken),
          credentials: 'include',
          body: JSON.stringify({ code }),
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        })
        if (res.status === 401) return { status: 'unauthorized' }
        if (res.status === 404 || res.status === 400) return { status: 'invalid' }
        if (res.status === 429) return { status: 'rate_limited' }
        if (res.status === 409) {
          const conflict = RedeemConflictResponse.parse(await res.json())
          if (conflict.wallet) setWallet(conflict.wallet)
          return { status: conflict.status }
        }
        if (!res.ok) throw new Error(`redeem ${res.status}`)
        const data = RedeemCodeResponse.parse(await res.json())
        if (data.wallet) setWallet(data.wallet)
        return { status: 'redeemed', coinsAwarded: data.coinsAwarded }
      } catch {
        return { status: 'error' }
      }
    },
    [apiBase, playerToken],
  )

  const openPromoModal = useCallback(() => setPromoModalOpen(true), [])
  const closePromoModal = useCallback(() => setPromoModalOpen(false), [])
  const openVipModal = useCallback(() => setVipModalOpen(true), [])
  const closeVipModal = useCallback(() => setVipModalOpen(false), [])
  const openCoinShop = useCallback(() => setCoinShopOpen(true), [])
  const closeCoinShop = useCallback(() => setCoinShopOpen(false), [])

  return {
    wallet,
    refreshWallet,
    walletUnauthorized,
    setWallet,
    catalog,
    currency,
    setCurrency,
    coinShopOpen,
    openCoinShop,
    closeCoinShop,
    billingError,
    isClaimingDaily,
    isClaimingPassDaily,
    checkoutPackId,
    topupSucceeded,
    dismissTopupSuccess,
    claimDailyCheckin,
    claimPassDaily,
    startCheckout,
    redeemPromoCode,
    promoModalOpen,
    openPromoModal,
    closePromoModal,
    vipModalOpen,
    openVipModal,
    closeVipModal,
  }
}
export type CoinWallet = ReturnType<typeof useCoinWallet>
