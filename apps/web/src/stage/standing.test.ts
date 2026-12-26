import { expect, test } from 'vitest'
import { standing } from './standing.ts'

const stand = (who: string, spot: 'left' | 'back' | 'away') => ({ stand: [{ who, spot }] })

test('a story can put somebody on stage who has not said a word', () => {
  expect(standing([{ stage: stand('boss', 'back') }])).toEqual([{ id: 'boss', spot: 'back' }])
})

test('people stay where they were put until they are put elsewhere', () => {
  const lines = [{ who: 'mom', stage: stand('mom', 'left') }, { who: 'son' }]
  expect(standing(lines)).toEqual([{ id: 'mom', spot: 'left' }, { id: 'son' }])
  expect(standing([...lines, { stage: stand('mom', 'back') }])[0]).toEqual({
    id: 'mom',
    spot: 'back',
  })
})

test('somebody who leaves while speaking is seen to the end of the line, then gone', () => {
  const goodbye = { who: 'mom', stage: stand('mom', 'away') }
  expect(standing([goodbye]).map(({ id }) => id)).toEqual(['mom'])
  expect(standing([goodbye, { who: 'son' }]).map(({ id }) => id)).toEqual(['son'])
})

test('whoever left can come back', () => {
  const lines = [{ who: 'mom' }, { stage: stand('mom', 'away') }, { who: 'mom' }]
  expect(standing(lines).map(({ id }) => id)).toEqual(['mom'])
})
