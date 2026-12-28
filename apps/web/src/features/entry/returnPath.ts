const DEFAULT_PATH = '/episodes'
const LOGIN_PATH = '/login'

export function loginPath(next: string = DEFAULT_PATH): string {
  return `${LOGIN_PATH}?next=${encodeURIComponent(next)}`
}

/** `next` comes from the address bar, so anything that could leave this site falls back to Episodes. */
export function safeReturnPath(next: string | null, origin: string): string {
  if (!next || !URL.canParse(next, origin)) return DEFAULT_PATH
  const url = new URL(next, origin)
  if (url.origin !== origin || url.pathname.startsWith('//')) return DEFAULT_PATH
  if (url.pathname === LOGIN_PATH) return DEFAULT_PATH
  return `${url.pathname}${url.search}${url.hash}`
}
