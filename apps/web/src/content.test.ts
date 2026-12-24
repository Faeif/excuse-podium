import { LOCALES } from '@ep/contracts'
import { expect, test } from 'vitest'
import { situationText, stageSpecs, stagesIn, stageViewFor } from './content.ts'

const THAI = /\p{Script=Thai}/u

test('a room speaks its own language in every built-in stage', () => {
  for (const { id: stageId, situations } of stageSpecs) {
    for (const locale of LOCALES) {
      const isThai = locale === 'th'
      expect(THAI.test(stageViewFor({ stageId, locale })?.text.title ?? '')).toBe(isThai)
      for (const situationId of situations) {
        expect(THAI.test(situationText({ stageId, locale, situationId }) ?? '')).toBe(isThai)
      }
    }
  }
})

test('the stages keep their order in both languages', () => {
  const ids = (language: string) => stagesIn(language).map(({ spec }) => spec.id)
  expect(ids('en-US')).toEqual(ids('th'))
})
