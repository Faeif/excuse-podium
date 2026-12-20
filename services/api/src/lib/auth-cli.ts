import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { getCliAuth } from './auth.ts'

const rootEnv = resolve(fileURLToPath(new URL('../../../../.env', import.meta.url)))
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv)

export const auth = getCliAuth()
