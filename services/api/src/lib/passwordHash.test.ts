import { hashPassword as libraryHash } from 'better-auth/crypto'
import { expect, test } from 'vitest'
import { hashPassword, isPassword } from './passwordHash.ts'

const PASSWORD = 'แมวกินปลาทูตอนตีสอง'

test('only the right password fits, and nothing of it can be read in the hash', async () => {
  const hash = await hashPassword(PASSWORD)
  expect(hash).not.toContain(PASSWORD)
  expect(await isPassword({ hash, password: PASSWORD })).toBe(true)
  expect(await isPassword({ hash, password: `${PASSWORD} ` })).toBe(false)
})

test('the same password never gives the same hash twice', async () => {
  expect(await hashPassword(PASSWORD)).not.toBe(await hashPassword(PASSWORD))
})

test('accounts from before the cost was raised can still sign in', async () => {
  const hash = await libraryHash(PASSWORD)
  expect(await isPassword({ hash, password: PASSWORD })).toBe(true)
  expect(await isPassword({ hash, password: 'something else' })).toBe(false)
})
