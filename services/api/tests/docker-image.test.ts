import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { expect, test } from 'vitest'

const api = resolve(import.meta.dirname, '..')
const repo = resolve(api, '../..')

test('every shared file the server imports is copied into its image', () => {
  const copied = [
    ...readFileSync(join(api, 'Dockerfile'), 'utf8').matchAll(/^COPY (packages\/\S+) /gm),
  ].map(([, path]) => path ?? '')
  const imported = readdirSync(join(api, 'src'), { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
    .flatMap((file) => {
      const path = join(api, 'src', file)
      return [...readFileSync(path, 'utf8').matchAll(/from '(\.[^']*\/packages\/[^']+)'/g)].map(
        ([, target]) => resolve(path, '..', target ?? '').slice(repo.length + 1),
      )
    })
  expect(imported.length).toBeGreaterThan(0)
  const missing = imported.filter(
    (file) => !copied.some((path) => file === path || file.startsWith(`${path}/`)),
  )
  expect(missing).toEqual([])
  // Its files are read by path while the server starts, so a list of them would go out of date.
  expect(copied).toContain('packages/scenarios')
  expect(copied).toContain('packages/assets/public/files/backdrop')
})
