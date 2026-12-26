import { expect, test, vi } from 'vitest'
import { signUpProblem } from './signUpRules.ts'

const account = { name: 'Mint', email: 'mint@kmutt.ac.th', password: 'four horses drink tea' }
const lookups = (takesMail?: boolean, isLeaked?: boolean) => ({
  takesMail: vi.fn(async () => takesMail),
  isLeaked: vi.fn(async () => isLeaked),
})

const nobody = async () => false

test('a good address and password pass', async () => {
  expect(await signUpProblem(account, lookups(true, false), nobody)).toBeUndefined()
})

test('a host that takes no mail, and a password from a leak, are turned away', async () => {
  expect(await signUpProblem(account, lookups(false, false), nobody)).toBe('EMAIL_UNREACHABLE')
  expect(await signUpProblem(account, lookups(true, true), nobody)).toBe('PASSWORD_COMPROMISED')
})

test('nobody is turned away because a lookup is down', async () => {
  expect(await signUpProblem(account, lookups(), nobody)).toBeUndefined()
})

test('throwaway mail and personal passwords are refused without asking anybody', async () => {
  const asked = lookups(true, false)
  expect(await signUpProblem({ ...account, email: 'x@Mailinator.com' }, asked, nobody)).toBe(
    'EMAIL_THROWAWAY',
  )
  expect(await signUpProblem({ ...account, password: 'mint-kmutt' }, asked, nobody)).toBe(
    'PASSWORD_PERSONAL',
  )
  expect(asked.isLeaked).not.toHaveBeenCalled()
})

test('an address that already leads to an account is said so', async () => {
  expect(await signUpProblem(account, lookups(true, false), async () => true)).toBe('EMAIL_TAKEN')
})
