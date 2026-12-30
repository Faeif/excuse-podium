import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

const STEP = 24
/** After this many somebody has to ask for more, or the end of the page can never be reached. */
export const BY_ITSELF = 60
/** How far below the screen the next ones are fetched. */
const AHEAD = '800px'

/** Kept with the page in the browser's history, so going back finds it as it was left. */
function keptNumber(name: 'shown' | 'y', without: number): number {
  const kept = window.history.state?.[name]
  return typeof kept === 'number' ? kept : without
}
const keepNumber = (name: 'shown' | 'y', value: number) =>
  window.history.replaceState({ ...window.history.state, [name]: value }, '')
const shownBefore = () => keptNumber('shown', STEP)
/** Whether somebody comes back to this page and had scrolled down on it. */
export const isBack = () => keptNumber('y', 0) > 0

/** Safari allows only so many changes to the history, so it waits until the scrolling has stopped. */
const STILL_MS = 150

/** Goes back to where the page was left, as soon as it is there. */
export function useKeepPlace(isReady: boolean) {
  useLayoutEffect(() => {
    if (!isReady) return
    if (isBack()) window.scrollTo(0, keptNumber('y', 0))
    let still: number | undefined
    const onScroll = () => {
      window.clearTimeout(still)
      still = window.setTimeout(() => keepNumber('y', window.scrollY), STILL_MS)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.clearTimeout(still)
      window.removeEventListener('scroll', onScroll)
    }
  }, [isReady])
}

/**
 * Runs `onNear` when the returned element is close to the screen, and looks again after `length`
 * changed: what came may not have been enough to push it away.
 */
export function useNear(onNear: () => void, isOn: boolean, length = 0) {
  const element = useRef<HTMLDivElement>(null)
  // biome-ignore lint/correctness/useExhaustiveDependencies: length is the reason to look again
  useEffect(() => {
    if (!isOn || !element.current) return
    const watcher = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) onNear()
      },
      { rootMargin: AHEAD },
    )
    watcher.observe(element.current)
    return () => watcher.disconnect()
  }, [onNear, isOn, length])
  return element
}

/** Shows a long list smoothly as somebody scrolls, without pausing behind a "Show more" wall. */
export function useGrowingList(total: number) {
  const [shown, setShown] = useState(() => Math.min(total || STEP, Math.max(STEP, shownBefore())))
  const grow = useCallback(() => setShown((count) => Math.min(total, count + STEP)), [total])
  useEffect(() => {
    setShown((count) => {
      if (total <= STEP) return total
      return Math.min(total, Math.max(STEP, count))
    })
  }, [total])
  useEffect(() => keepNumber('shown', shown), [shown])
  const isMore = shown < total
  const end = useNear(grow, isMore, shown)
  return {
    shown,
    end,
    left: Math.max(0, total - shown),
    asks: false,
    goOn: grow,
  }
}
