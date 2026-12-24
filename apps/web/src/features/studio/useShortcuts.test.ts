import { expect, test } from 'vitest'
import { shortcutOf } from './useShortcuts.ts'

const press = (more: Partial<KeyboardEvent>) => shortcutOf(more as KeyboardEvent)

test('a shortcut is found by its place, so a Thai keyboard works too', () => {
  expect(press({ metaKey: true, code: 'KeyZ', key: 'ผ' })).toBe('undo')
  expect(press({ ctrlKey: true, shiftKey: true, code: 'KeyZ', key: 'Z' })).toBe('redo')
  expect(press({ metaKey: true, code: 'Enter', key: 'Enter' })).toBe('try')
  expect(press({ shiftKey: true, code: 'Slash', key: 'ฦ' })).toBe('help')
  expect(press({ code: 'Space', key: ' ' })).toBe('play')
})

test('letters alone, and keys held with others, do nothing', () => {
  expect(press({ code: 'KeyZ', key: 'z' })).toBeUndefined()
  expect(press({ metaKey: true, altKey: true, code: 'KeyC', key: 'c' })).toBeUndefined()
})
