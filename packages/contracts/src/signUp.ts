/** Long enough to be hard to guess. No symbols are asked for: they make people pick worse passwords. */
export const MIN_PASSWORD_LENGTH = 10
/** What a password must still have once everything others know about its owner is taken out. */
const OWN_PART = 6
const TOO_COMMON = ['excusepodium', 'excuse', 'podium']

export const SIGN_UP_PROBLEMS = [
  'EMAIL_UNREACHABLE',
  'EMAIL_THROWAWAY',
  'EMAIL_TAKEN',
  'PASSWORD_TOO_SHORT',
  'PASSWORD_PERSONAL',
  'PASSWORD_COMPROMISED',
] as const
export type SignUpProblem = (typeof SIGN_UP_PROBLEMS)[number]

/** The number that is mailed to a new account. */
export const EMAIL_CODE_LENGTH = 6
/** How long somebody waits before they can ask for another one. */
export const EMAIL_CODE_WAIT_SECONDS = 60

export interface NewAccount {
  name: string
  email: string
  password: string
}

/** Whether a password is little more than its owner's name or address. */
export function isPersonal({ name, email, password }: NewAccount): boolean {
  const known = [...email.toLowerCase().split(/[@.+_-]/), ...name.toLowerCase().split(/\s+/)]
  const rest = [...known, ...TOO_COMMON]
    .filter((part) => part.length > 2)
    .sort((a, b) => b.length - a.length)
    .reduce((left, part) => left.replaceAll(part, ''), password.toLowerCase())
  return rest.length < OWN_PART && rest.length < password.length
}

const GMAIL = ['gmail.com', 'googlemail.com']

/** Where mail to an address ends up: a+b@ is a@, and Gmail does not see dots. */
export function mailboxOf(email: string): string {
  const [local = '', host = ''] = email.trim().toLowerCase().split('@')
  const [user = ''] = local.split('+')
  return GMAIL.includes(host) ? `${user.replaceAll('.', '')}@gmail.com` : `${user}@${host}`
}

const MAIL_HOSTS = ['gmail.com', 'hotmail.com', 'outlook.com', 'yahoo.com', 'icloud.com']

function editsBetween(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) {
      const change = (row[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1)
      next.push(Math.min(change, (row[j] ?? 0) + 1, (next[j - 1] ?? 0) + 1))
    }
    row = next
  }
  return row[b.length] ?? 0
}

/** The address somebody probably meant, when its host is one slip away from a well-known one. */
export function meantEmail(email: string): string | undefined {
  const [, user, host] = /^([^@\s]+)@([^@\s]+)$/.exec(email.trim().toLowerCase()) ?? []
  if (!user || !host || MAIL_HOSTS.includes(host)) return undefined
  const meant = MAIL_HOSTS.find((known) => editsBetween(host, known) <= 2)
  return meant && `${user}@${meant}`
}
