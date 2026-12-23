import { expect, test } from 'vitest'
import { matchesLiveWord } from './wordMatch.ts'

test('matchesLiveWord filters Thai false-positive compounds and uses English word boundaries', () => {
  expect(matchesLiveWord('ผมหัวเราะหนักมาก', 'เรา')).toBe(false)
  expect(matchesLiveWord('เราไม่ได้ทำ', 'เรา')).toBe(true)
  expect(matchesLiveWord('แฟลชไดรฟ์พังครับ', 'แฟลชไดรฟ์')).toBe(true)
  expect(matchesLiveWord('The cat sat', 'cat')).toBe(true)
  expect(matchesLiveWord('caterpillar', 'cat')).toBe(false)
})
