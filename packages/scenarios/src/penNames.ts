import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PenName } from '@ep/contracts'
import { z } from 'zod'
import { CATALOG_DIR } from './catalog.ts'

let cached: readonly PenName[] | null = null

export function loadPenNames(): readonly PenName[] {
  cached ??= z
    .array(PenName)
    .parse(JSON.parse(readFileSync(join(CATALOG_DIR, 'pen-names.json'), 'utf8')))
  return cached
}
