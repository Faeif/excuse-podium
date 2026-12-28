import { randomBytes, type ScryptOptions, scrypt, timingSafeEqual } from 'node:crypto'
import { verifyPassword } from 'better-auth/crypto'

/** The least OWASP asks of scrypt. One hash takes 32 MB, so that guessing in bulk is dear. */
const COST = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }
const KEY_BYTES = 64
/** Says how a password was hashed, so that the cost can be raised again later. */
const MARK = 'scrypt-15-8-3'

const derive = (password: string, salt: Buffer, options: ScryptOptions) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(password.normalize('NFKC'), salt, KEY_BYTES, options, (error, key) =>
      error ? reject(error) : resolve(key),
    ),
  )

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await derive(password, salt, COST)
  return [MARK, salt.toString('base64'), key.toString('base64')].join('$')
}

/** Hashes without the mark were made by the library, before the cost was raised. */
export async function isPassword({ hash, password }: { hash: string; password: string }) {
  const [mark, salt, key] = hash.split('$')
  if (mark !== MARK || !salt || !key) return verifyPassword({ hash, password })
  const kept = Buffer.from(key, 'base64')
  const given = await derive(password, Buffer.from(salt, 'base64'), COST)
  return kept.length === given.length && timingSafeEqual(kept, given)
}
