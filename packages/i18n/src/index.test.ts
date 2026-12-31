import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'
import { normalizeLocale, normalizeUiLocale, SOURCE_LOCALE, UI_LOCALES } from './index.ts'

const MESSAGES = fileURLToPath(new URL('../messages', import.meta.url))

const keys = (obj: Record<string, unknown>, prefix = ''): string[] =>
  Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === 'object'
      ? keys(v as Record<string, unknown>, `${prefix}${k}.`)
      : [`${prefix}${k}`],
  )

const read = (locale: string, ns: string) =>
  JSON.parse(readFileSync(join(MESSAGES, locale, ns), 'utf8')) as Record<string, unknown>

const namespaces = readdirSync(join(MESSAGES, SOURCE_LOCALE))

test.each(UI_LOCALES.filter((l) => l !== SOURCE_LOCALE))(
  '%s has exactly the source locale keys in every namespace',
  (locale) => {
    expect(readdirSync(join(MESSAGES, locale)).sort()).toEqual([...namespaces].sort())
    for (const ns of namespaces)
      expect(keys(read(locale, ns)).sort()).toEqual(keys(read(SOURCE_LOCALE, ns)).sort())
  },
)

test('no message is empty', () => {
  for (const locale of UI_LOCALES)
    for (const ns of namespaces) {
      const msgs = read(locale, ns)
      for (const key of keys(msgs)) {
        const value = key
          .split('.')
          .reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], msgs)
        expect(typeof value === 'string' && value.trim().length > 0, `${locale}/${ns}:${key}`).toBe(
          true,
        )
      }
    }
})

test('normalizeLocale maps BCP-47 tags cleanly and falls back to source locale', () => {
  expect(normalizeLocale('en-US')).toBe('en')
  expect(normalizeLocale('TH_th')).toBe('th')
  expect(normalizeLocale('ja-JP')).toBe('th')
  expect(normalizeLocale(null)).toBe('th')
  expect(normalizeUiLocale('zh-Hant')).toBe('zh-TW')
  expect(normalizeUiLocale('zh-HK')).toBe('zh-TW')
  expect(normalizeUiLocale('pt-br')).toBe('pt-BR')
  expect(normalizeUiLocale('ko-KR')).toBe('ko')
  expect(normalizeUiLocale('ja-JP')).toBe('ja')
  expect(normalizeUiLocale('id-ID')).toBe('id')
  expect(normalizeUiLocale('vi-VN')).toBe('vi')
  expect(normalizeUiLocale('es-MX')).toBe('es')
})
