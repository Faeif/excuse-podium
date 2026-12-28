import { expect, test } from 'vitest'
import { codeError } from './effectCode.ts'

test('code is read but never run, and mistakes are named with their line', () => {
  expect(codeError('function draw(ctx, stage) {}')).toBeUndefined()
  expect(codeError('throw new Error("ran")\nfunction draw() {}')).toBeUndefined()
  expect(codeError('const a = 1\nfunction draw( {')).toMatch(/line 2: /)
  expect(codeError('const a = 1')).toContain('needs a function draw')
})
