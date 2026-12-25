const KEY = 'ep:device'

/** A made-up name for this browser, so that a room can tell it apart without knowing who it is. */
export function deviceId(): string | undefined {
  try {
    const known = window.localStorage.getItem(KEY)
    if (known) return known
    const made = crypto.randomUUID()
    window.localStorage.setItem(KEY, made)
    return made
  } catch {
    return undefined
  }
}
