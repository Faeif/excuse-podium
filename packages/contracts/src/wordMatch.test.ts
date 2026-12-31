import { expect, test } from 'vitest'
import { matchesLiveWord, saysWholeWord } from './wordMatch.ts'

test('matchesLiveWord filters Thai false-positive compounds and uses English word boundaries', () => {
  expect(matchesLiveWord('ผมหัวเราะหนักมาก', 'เรา')).toBe(false)
  expect(matchesLiveWord('เราไม่ได้ทำ', 'เรา')).toBe(true)
  expect(matchesLiveWord('แฟลชไดรฟ์พังครับ', 'แฟลชไดรฟ์')).toBe(true)
  expect(matchesLiveWord('The cat sat', 'cat')).toBe(true)
  expect(matchesLiveWord('caterpillar', 'cat')).toBe(false)
})

test.each([
  ['หิวความน่ารักของคนซื้อ', 'รัก', false],
  ['ทั้งกลุ่มก็เห็น', 'งก', false],
  ['แน่นอนอยู่แล้ว', 'นอน', false],
  ['เอาหมอนมาให้', 'หมอ', false],
  ['ผมรักเธอ', 'รัก', true],
  ['ไม่ได้ขโมยแมวนะ', 'ขโมย', true],
  ['He said CAT!', 'cat', true],
  ['caterpillar', 'cat', false],
])('saysWholeWord: %s / %s is %s', (text, word, said) => {
  expect(saysWholeWord(text, word)).toBe(said)
})

test('saysWholeWord accepts explicit locale for non-Thai segmentation', () => {
  expect(saysWholeWord('私と彼は渋谷で会った', '渋谷', 'ja')).toBe(true)
  expect(saysWholeWord('오늘 비가 많이 와요', '비가', 'ko')).toBe(true)
})
