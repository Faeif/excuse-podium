import { expect, test } from 'vitest'
import { sharedLine, wrapWords } from './shareCard.ts'

const upTo = (letters: number) => (line: string) => line.length <= letters

test('Thai breaks between words, and what is too long ends in dots', () => {
  const text = 'แมวกินโปรเจกต์ของผมหมดเลยครับอาจารย์'
  const lines = wrapWords(text, upTo(14))
  expect(lines.join('')).toBe(text)
  expect(lines.every((line) => line.length <= 14)).toBe(true)
  const short = wrapWords(text, upTo(14), 2)
  expect(short).toHaveLength(2)
  expect(short[1]).toMatch(/…$/)
})

test('a reply is shared together with the excuse it answers', () => {
  const said = { backdrop: 'backdrop.dorm-kitchen', portrait: undefined }
  const lines = [
    { ...said, isYou: true, name: undefined, say: 'แมวกิน' },
    { ...said, isYou: false, name: 'แม่', say: 'แมวตัวไหน' },
    { ...said, isYou: false, name: 'แม่', say: 'บ้านเราไม่มีแมว' },
  ]
  expect(sharedLine(lines, 1, 'เค้ก')).toMatchObject({ you: 'แมวกิน', say: 'แมวตัวไหน' })
  expect(sharedLine(lines, 2, 'เค้ก')?.you).toBeUndefined()
  expect(sharedLine(lines, 9, 'เค้ก')).toBeNull()
})
