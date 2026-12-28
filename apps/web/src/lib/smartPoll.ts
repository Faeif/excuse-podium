export type SmartPollOptions = {
  /** Initial interval in ms when active. */
  baseMs: number
  /** Upper bound for exponential backoff when unchanged. */
  maxMs: number
  /** Multiplier applied after each idle tick (default 1.5). */
  factor?: number
  /** Runs each tick; return `true` if something changed (resets delay to baseMs). */
  tick: () => Promise<boolean | undefined> | boolean | undefined
}

/**
 * Visibility-aware exponential backoff poller.
 * Automatically pauses when the browser tab is hidden and resumes immediately on focus.
 */
export function startSmartPoll({
  baseMs,
  maxMs,
  factor = 1.5,
  tick,
}: SmartPollOptions): () => void {
  let stopped = false
  let delay = baseMs
  let timer: ReturnType<typeof setTimeout> | null = null

  const clear = () => {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  }

  const scheduleNext = () => {
    clear()
    if (stopped || document.visibilityState !== 'visible') return
    timer = setTimeout(() => {
      timer = null
      void runTick()
    }, delay)
  }

  const runTick = async () => {
    if (stopped || document.visibilityState !== 'visible') return
    try {
      const changed = await tick()
      delay = changed ? baseMs : Math.min(maxMs, Math.round(delay * factor))
    } catch {
      delay = Math.min(maxMs, Math.round(delay * factor))
    }
    scheduleNext()
  }

  const onVisibility = () => {
    if (document.visibilityState === 'visible') {
      delay = baseMs
      void runTick()
    } else {
      clear()
    }
  }

  document.addEventListener('visibilitychange', onVisibility)
  scheduleNext()

  return () => {
    stopped = true
    clear()
    document.removeEventListener('visibilitychange', onVisibility)
  }
}
