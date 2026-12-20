import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { renderTheme, THEME_PATH } from './scripts/build-theme.ts'
import { color } from './src/index.ts'

test('committed theme.css matches the token source', () => {
  expect(readFileSync(THEME_PATH, 'utf8')).toBe(renderTheme())
})

test('every color token becomes a Tailwind color variable', () => {
  const css = renderTheme()
  for (const name of Object.keys(color)) expect(css).toContain(`--color-${name}:`)
})

test('Tailwind default palette is wiped so off-token classes do not exist', () => {
  expect(renderTheme()).toContain('--color-*: initial;')
})
