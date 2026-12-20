import { useCallback, useEffect, useState } from 'react'
import {
  type BillingCurrency,
  type BillingErrorCode,
  CatalogResponse,
  CheckoutResponse,
  DailyCheckinResponse,
  type PackId,
  WalletResponse,
  type WalletView,
} from '../lib/billing.ts'

const FETCH_TIMEOUT_MS = 8_000
// Stripe webhook can land a few seconds after the redirect back; refetch once so new coins show up.
const TOPUP_REFETCH_DELAY_MS = 3_000

export interface CoinWalletParams {
  enabled: boolean
  playerToken: string | null
  apiBase: string
  defaultCurrency: BillingCurrency
}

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
  const [wallet, setWallet] = useState<WalletView | null>(null)
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null)
  const [currency, setCurrency] = useState<BillingCurrency>(params.defaultCurrency)
  const [coinShopOpen, setCoinShopOpen] = useState(false)
  const [billingError, setBillingError] = useState<BillingErrorCode | null>(null)
  const [isClaimingDaily, setIsClaimingDaily] = useState(false)
  const [checkoutPackId, setCheckoutPackId] = useState<PackId | null>(null)
  const [topupSucceeded, setTopupSucceeded] = useState(readTopupSuccessFlag)

  const refreshWallet = useCallback(async () => {
    try {
      const res = await fetch(`${apiBase}/api/billing/wallet`, {
        headers: authHeaders(playerToken),
        credentials: 'include',
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      })
      if (res.status === 401) {
        setWallet(null)
        return
      }
      if (!res.ok) throw new Error(`wallet ${res.status}`)
      setWallet(WalletResponse.parse(await res.json()).wallet)
    } catch {
      if (playerToken) setBillingError('load')
    }
  }, [apiBase, playerToken])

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
      if (!res.ok) throw new Error(`checkin ${res.status}`)
      setWallet(DailyCheckinResponse.parse(await res.json()).wallet)
    } catch {
      setBillingError('checkin')
    } finally {
      setIsClaimingDaily(false)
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
            returnPath: buildCheckoutReturnPath(window.location.pathname, window.location.search),
          }),
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        })
        if (!res.ok) throw new Error(`checkout ${res.status}`)
        window.location.assign(CheckoutResponse.parse(await res.json()).checkoutUrl)
      } catch {
        setBillingError('checkout')
        setCheckoutPackId(null)
      }
    },
    [apiBase, playerToken],
  )

  const openCoinShop = useCallback(() => setCoinShopOpen(true), [])
  const closeCoinShop = useCallback(() => setCoinShopOpen(false), [])

  return {
    wallet,
    setWallet,
    catalog,
    currency,
    setCurrency,
    coinShopOpen,
    openCoinShop,
    closeCoinShop,
    billingError,
    isClaimingDaily,
    checkoutPackId,
    topupSucceeded,
    dismissTopupSuccess,
    claimDailyCheckin,
    startCheckout,
  }
}
