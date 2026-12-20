import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { color } from '../src/index.ts'
import { renderTheme, THEME_PATH } from './build-theme.ts'

test('committed theme.css matches the token source', () => {
  expect(readFileSync(THEME_PATH, 'utf8')).toBe(renderTheme())
})

test('every color token becomes a Tailwind color variable', () => {
  const css = renderTheme()
  for (const name of Object.keys(color)) expect(css).toContain(`--color-${name}:`)
})

test('Tailwind default palette and blurred drop-shadows are wiped', () => {
  const css = renderTheme()
  expect(css).toContain('--color-*: initial;')
  expect(css).toContain('--drop-shadow-*: initial;')
})

test('motion durations emit Tailwind v4 --transition-duration-* variables', () => {
  const css = renderTheme()
  expect(css).toContain('--transition-duration-fast: 150ms;')
  expect(css).toContain('--transition-duration-normal: 300ms;')
})
