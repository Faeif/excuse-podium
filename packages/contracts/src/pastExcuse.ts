/** What a player said in other stories can come back in one: "{past1|my cat sat on it}". The words after the bar are for somebody without a past. */
const PAST = /\{past([1-3])\|([^{}]*)\}/g

export const PAST_LIMITS = { excuses: 3, chars: 90 } as const

export const recallsPast = (text: string): boolean => text.search(PAST) >= 0

export const fillPast = (text: string, past: readonly string[] = []): string =>
  text.replace(
    PAST,
    (_, number: string, otherwise: string) => past[Number(number) - 1] ?? otherwise,
  )
