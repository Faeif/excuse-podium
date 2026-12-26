import { Resolver } from 'node:dns/promises'
import { isPersonal, type NewAccount, type SignUpProblem } from '@ep/contracts'
import { isPasswordCompromised } from 'better-auth/plugins/haveibeenpwned'
import throwaway from './throwawayMail.json' with { type: 'json' }

const LOOKUP_MS = 2500
/** shortcut: the best-known services only, switch to a maintained list if people get around it. */
const THROWAWAY = new Set(throwaway)
const NO_SUCH_HOST = new Set(['ENOTFOUND', 'ENODATA'])

/** What has to be asked of others. Each answers `undefined` when it cannot tell. */
export interface SignUpLookups {
  takesMail: (host: string) => Promise<boolean | undefined>
  isLeaked: (password: string) => Promise<boolean | undefined>
}

/** Whether an address already leads to somebody's account. */
type IsTaken = (email: string) => Promise<boolean>

const codeOf = (error: unknown) => (error as { code?: string }).code ?? ''

async function takesMail(host: string): Promise<boolean | undefined> {
  const dns = new Resolver({ timeout: LOOKUP_MS, tries: 1 })
  try {
    // A single empty name is how a host says that it takes no mail.
    return (await dns.resolveMx(host)).some(({ exchange }) => exchange !== '' && exchange !== '.')
  } catch (error) {
    if (!NO_SUCH_HOST.has(codeOf(error))) return undefined
  }
  try {
    // Without a mail server of its own, mail goes to the host itself.
    return (await dns.resolve4(host)).length > 0
  } catch (error) {
    return NO_SUCH_HOST.has(codeOf(error)) ? false : undefined
  }
}

const isLeaked = (password: string) =>
  Promise.race([
    isPasswordCompromised(password).catch(() => undefined),
    new Promise<undefined>((resolve) => setTimeout(resolve, LOOKUP_MS)),
  ])

export const signUpLookups: SignUpLookups = { takesMail, isLeaked }

/** What is wrong with a new account, if anything. Nobody is turned away because a lookup is down. */
export async function signUpProblem(
  account: NewAccount,
  lookups: SignUpLookups,
  isTaken: IsTaken,
): Promise<SignUpProblem | undefined> {
  const host = account.email.toLowerCase().split('@').at(-1) ?? ''
  if (THROWAWAY.has(host)) return 'EMAIL_THROWAWAY'
  if (await isTaken(account.email)) return 'EMAIL_TAKEN'
  const [reachable, password] = await Promise.all([
    lookups.takesMail(host),
    passwordProblem(account, lookups),
  ])
  return reachable === false ? 'EMAIL_UNREACHABLE' : password
}

/** What is wrong with a password that is long enough: a new account's, or a changed one. */
export async function passwordProblem(
  owner: NewAccount,
  { isLeaked }: Pick<SignUpLookups, 'isLeaked'>,
): Promise<SignUpProblem | undefined> {
  if (isPersonal(owner)) return 'PASSWORD_PERSONAL'
  return (await isLeaked(owner.password)) ? 'PASSWORD_COMPROMISED' : undefined
}
