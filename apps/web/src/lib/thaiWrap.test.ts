import { expect, test } from 'vitest'
import { keepThaiWords } from './thaiWrap.ts'

const glued = (text: string) => keepThaiWords(text).replaceAll('\u2060', '~')

test.each([
  ['เช็กชื่อตอนตีหนึ่ง', /^เช็~ก/],
  ['สติกเกอร์', /^สติ~ก~เกอร์$/],
  ['รูมเมท', /^รู~ม~เมท$/],
])('keeps %s in one piece', (text, expected) => {
  expect(glued(text)).toMatch(expected)
})

test('leaves other text and ordinary Thai words alone', () => {
  for (const text of ['Check the roll book', 'ผมช่วยยายข้ามถนน', 'ชั้น 2 ณ หอพัก', ''])
    expect(keepThaiWords(text)).toBe(text)
})

test('never changes the words themselves', () => {
  const text = 'หัวหน้าหอเช็กชื่อรูมเมท แล้วติดสติกเกอร์ 3 แผ่น!'
  expect(keepThaiWords(text).replaceAll('\u2060', '')).toBe(text)
})
