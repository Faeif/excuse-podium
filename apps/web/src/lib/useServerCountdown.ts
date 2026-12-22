import { useEffect, useState } from 'react'

export function useServerCountdown(deadline: number | null, clockOffsetMs: number): number | null {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (deadline === null) return
    setNow(Date.now())
    const timer = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(timer)
  }, [deadline])

  return deadline === null ? null : Math.max(0, Math.ceil((deadline - now - clockOffsetMs) / 1000))
}
