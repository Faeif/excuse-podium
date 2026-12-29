import { createHash } from 'node:crypto'
import type { Redis } from 'ioredis'

const shaCache = new Map<string, string>()

export function scriptSha1(script: string): string {
  let sha = shaCache.get(script)
  if (!sha) {
    sha = createHash('sha1').update(script, 'utf8').digest('hex')
    shaCache.set(script, sha)
  }
  return sha
}

function isNoScriptError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err)
  return msg.includes('NOSCRIPT')
}

/**
 * Executes a Redis Lua script via EVALSHA (sending a 40-byte SHA-1 instead of KB of Lua source)
 * with automatic fallback to EVAL on NOSCRIPT (first load or Redis restart).
 */
export async function runLuaScript(
  redis: Pick<Redis, 'eval' | 'evalsha'>,
  script: string,
  numKeys: number,
  ...args: (string | number | Buffer)[]
): Promise<unknown> {
  const sha = scriptSha1(script)
  try {
    return await redis.evalsha(sha, numKeys, ...args)
  } catch (err) {
    if (isNoScriptError(err)) {
      return await redis.eval(script, numKeys, ...args)
    }
    throw err
  }
}
