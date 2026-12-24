import { blankStory, type Edit } from '@ep/contracts/story-edit'
import { expect, test } from 'vitest'
import { stepHistory } from './useStudio.ts'

const story = blankStory('th', { scene: 'ฉาก', lead: 'แม่', meter: 'ใจ' })
const start = { story, past: [], future: [], field: undefined }
const title =
  (value: string): Edit =>
  (current) => ({ ...current, title: value })

test('typing in one field is one step back, and it can be brought back', () => {
  const typed = ['เ', 'เค', 'เค้ก'].reduce(
    (history, value) => stepHistory(history, { kind: 'edit', edit: title(value), field: 'title' }),
    start as Parameters<typeof stepHistory>[0],
  )
  const undone = stepHistory(typed, { kind: 'undo' })
  expect(undone.story.title).toBe('')
  expect(stepHistory(undone, { kind: 'redo' }).story.title).toBe('เค้ก')
})

test('a new change after undo forgets what was undone', () => {
  const once = stepHistory(start, { kind: 'edit', edit: title('หนึ่ง') })
  const other = stepHistory(stepHistory(once, { kind: 'undo' }), {
    kind: 'edit',
    edit: title('สอง'),
  })
  expect(stepHistory(other, { kind: 'redo' }).story.title).toBe('สอง')
})

test('an edit that changes nothing leaves no step behind', () => {
  expect(stepHistory(start, { kind: 'edit', edit: (same) => same })).toBe(start)
})
