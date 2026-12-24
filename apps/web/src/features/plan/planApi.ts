import { PlanView } from '@ep/contracts'
import { useCallback, useEffect, useState } from 'react'
import { z } from 'zod'

const REQUEST_TIMEOUT_MS = 15_000
const Page = z.object({ url: z.url() })

const ask = (path: string, method = 'GET') =>
  fetch(path, { method, credentials: 'include', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })

/** Read again whenever `changed` is something new, such as the wallet after a purchase. */
export function usePlan(isSignedIn: boolean, changed: unknown) {
  const [plan, setPlan] = useState<PlanView | 'loading' | 'failed'>('loading')
  const refresh = useCallback(async () => {
    try {
      const response = await ask('/api/plan')
      if (!response.ok) throw new Error(`plan ${response.status}`)
      setPlan(PlanView.parse(await response.json()))
    } catch {
      setPlan((known) => (typeof known === 'object' ? known : 'failed'))
    }
  }, [])
  // biome-ignore lint/correctness/useExhaustiveDependencies: `changed` is only a reason to look again
  useEffect(() => {
    if (isSignedIn) void refresh()
  }, [isSignedIn, refresh, changed])
  return { plan, refresh }
}

/** Leaves for the page where a membership is changed or cancelled. */
export async function openMembership(): Promise<'left' | 'none' | 'failed'> {
  try {
    const response = await ask('/api/billing/membership', 'POST')
    if (response.status === 404) return 'none'
    if (!response.ok) return 'failed'
    window.location.assign(Page.parse(await response.json()).url)
    return 'left'
  } catch {
    return 'failed'
  }
}
