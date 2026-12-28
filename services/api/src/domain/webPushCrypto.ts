import {
  createCipheriv,
  createECDH,
  createPrivateKey,
  generateKeyPairSync,
  hkdfSync,
  randomBytes,
  sign,
} from 'node:crypto'
import { decodeBase64UrlStrict } from './pushEndpoint.ts'

const AUTH_INFO_PREFIX = Buffer.from('WebPush: info\0', 'utf8')
const CEK_INFO = Buffer.from('Content-Encoding: aes128gcm\0', 'utf8')
const NONCE_INFO = Buffer.from('Content-Encoding: nonce\0', 'utf8')
const RECORD_SIZE = 4096

export type VapidConfig = {
  publicKey: string
  privateKey: string
  subject: string
}

export type EncryptedPushPayload = {
  ciphertext: Buffer
  salt: Buffer
  serverPublicKey: Buffer
}

/** Generates a standard VAPID P-256 keypair in raw base64url format (65-byte public, 32-byte private). */
export function generateVapidKeys(): { publicKey: string; privateKey: string } {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
  const pubJwk = publicKey.export({ format: 'jwk' })
  const privJwk = privateKey.export({ format: 'jwk' })
  if (!pubJwk.x || !pubJwk.y || !privJwk.d) {
    throw new Error('Failed to export P-256 VAPID JWK components')
  }
  const x = Buffer.from(pubJwk.x, 'base64url')
  const y = Buffer.from(pubJwk.y, 'base64url')
  const rawPub = Buffer.concat([Buffer.from([0x04]), x, y])
  const rawPriv = Buffer.from(privJwk.d, 'base64url')
  return {
    publicKey: rawPub.toString('base64url'),
    privateKey: rawPriv.toString('base64url'),
  }
}

/**
 * Builds an RFC 8292 VAPID Authorization header (`vapid t=<jwt>, k=<base64url-pub>`)
 * using Node's native ES256 (P-256 / SHA-256 / IEEE P1363 signature format).
 */
export function buildVapidAuthHeader(
  audience: string,
  config: VapidConfig,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): string {
  const pubBytes = decodeBase64UrlStrict(config.publicKey)
  const privBytes = decodeBase64UrlStrict(config.privateKey)
  if (pubBytes?.length !== 65 || pubBytes[0] !== 0x04) {
    throw new Error('Invalid VAPID_PUBLIC_KEY: expected 65-byte uncompressed P-256 key')
  }
  if (privBytes?.length !== 32) {
    throw new Error('Invalid VAPID_PRIVATE_KEY: expected 32-byte P-256 scalar')
  }

  const keyObject = createPrivateKey({
    key: {
      kty: 'EC',
      crv: 'P-256',
      x: pubBytes.subarray(1, 33).toString('base64url'),
      y: pubBytes.subarray(33, 65).toString('base64url'),
      d: privBytes.toString('base64url'),
    },
    format: 'jwk',
  })

  const headerB64 = Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' })).toString('base64url')
  const payloadB64 = Buffer.from(
    JSON.stringify({
      aud: audience,
      exp: nowSeconds + 12 * 3600,
      sub: config.subject,
    }),
  ).toString('base64url')

  const signingInput = `${headerB64}.${payloadB64}`
  const signature = sign('sha256', Buffer.from(signingInput, 'utf8'), {
    key: keyObject,
    dsaEncoding: 'ieee-p1363',
  })

  const jwt = `${signingInput}.${signature.toString('base64url')}`
  return `vapid t=${jwt}, k=${pubBytes.toString('base64url')}`
}

/**
 * Encrypts a push message payload per RFC 8291 (`Content-Encoding: aes128gcm`) using Node 24 native crypto.
 * Optional `testInputs` allows deterministic RFC 8291 Section 5 test-vector verification.
 */
export function encryptPushPayload(
  plaintext: Buffer,
  subscriberPublicKey: Buffer,
  subscriberAuth: Buffer,
  testInputs?: { salt: Buffer; serverPrivateKey: Buffer },
): EncryptedPushPayload {
  if (subscriberPublicKey.length !== 65 || subscriberPublicKey[0] !== 0x04) {
    throw new Error('Subscriber public key must be 65-byte uncompressed P-256 point')
  }
  if (subscriberAuth.length !== 16) {
    throw new Error('Subscriber auth secret must be 16 bytes')
  }

  const ecdh = createECDH('prime256v1')
  if (testInputs) {
    ecdh.setPrivateKey(testInputs.serverPrivateKey)
  } else {
    ecdh.generateKeys()
  }

  const serverPublicKey = ecdh.getPublicKey()
  const sharedSecret = ecdh.computeSecret(subscriberPublicKey)
  const salt = testInputs ? testInputs.salt : randomBytes(16)

  const keyInfo = Buffer.concat([AUTH_INFO_PREFIX, subscriberPublicKey, serverPublicKey])
  const ikm = Buffer.from(hkdfSync('sha256', sharedSecret, subscriberAuth, keyInfo, 32))
  const cek = Buffer.from(hkdfSync('sha256', ikm, salt, CEK_INFO, 16))
  const nonce = Buffer.from(hkdfSync('sha256', ikm, salt, NONCE_INFO, 12))

  // RFC 8188 single final record: plaintext || 0x02 delimiter
  const paddedRecord = Buffer.concat([plaintext, Buffer.from([0x02])])
  const cipher = createCipheriv('aes-128-gcm', cek, nonce)
  const encrypted = Buffer.concat([cipher.update(paddedRecord), cipher.final()])
  const authTag = cipher.getAuthTag()

  // RFC 8188 aes128gcm header: salt(16) || rs(4) || idlen(1) || keyid(65)
  const header = Buffer.alloc(16 + 4 + 1 + serverPublicKey.length)
  salt.copy(header, 0)
  header.writeUInt32BE(RECORD_SIZE, 16)
  header.writeUInt8(serverPublicKey.length, 20)
  serverPublicKey.copy(header, 21)

  return {
    ciphertext: Buffer.concat([header, encrypted, authTag]),
    salt,
    serverPublicKey,
  }
}
