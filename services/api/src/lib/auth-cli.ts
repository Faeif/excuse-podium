import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createPgPool } from '../adapters/postgres.ts'
import { createAuth } from './auth.ts'
import { parseApiEnv } from './env.ts'

if (process.env.NODE_ENV !== 'production') {
  const rootEnv = resolve(fileURLToPath(new URL('../../../../.env', import.meta.url)))
  if (existsSync(rootEnv)) {
    try {
      process.loadEnvFile(rootEnv)
    } catch (err) {
      console.warn('failed to load local .env:', err)
    }
  }
}

const env = parseApiEnv(process.env)
export const auth = createAuth(createPgPool(env.DATABASE_URL), env)
