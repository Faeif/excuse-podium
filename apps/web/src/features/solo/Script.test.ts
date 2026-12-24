import { expect, test } from 'vitest'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { wordsOf } from './Script.tsx'

test('moving words lose nothing, and marks stay with the word before them', () => {
  const line = keepThaiWords('แมว!? ผีหัวหน้าหอเช็กชื่อ... จริงเหรอ')
  const words = wordsOf(line)
  expect(words.join('')).toBe(line)
  expect(words[0]).toBe('แมว!?')
  expect(words.some((word) => /^[!?.\u2060]/.test(word))).toBe(false)
})
