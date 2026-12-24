import { expect, test } from 'vitest'
import { blocksOf } from './Rich.tsx'

test('headings, lists and paragraphs are told apart, even half written', () => {
  expect(blocksOf('## แผน\nแม่ดุ\nแมวหนี\n\nต่อไป\n- หนึ่ง\n- สอง\n1. ก่อน\n2) หลัง\n**ยัง')).toEqual([
    { kind: 'heading', lines: ['แผน'] },
    { kind: 'words', lines: ['แม่ดุ', 'แมวหนี'] },
    { kind: 'words', lines: ['ต่อไป'] },
    { kind: 'bullets', lines: ['หนึ่ง', 'สอง'] },
    { kind: 'numbers', lines: ['ก่อน', 'หลัง'] },
    { kind: 'words', lines: ['**ยัง'] },
  ])
})
