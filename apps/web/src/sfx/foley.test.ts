import { STAGE_SOUNDS } from '@ep/contracts'
import { expect, test } from 'vitest'
import { FOLEY, soundSeconds } from './foley.ts'

/** A sound that goes on for longer would still be heard under the next lines. */
const LONGEST = 4.5

test.each(STAGE_SOUNDS)(
  '%s is over before it gets in the way, and never starts from silence',
  (id) => {
    expect(soundSeconds(id)).toBeLessThanOrEqual(LONGEST)
    for (const { from, to = from, peak } of FOLEY[id].layers) {
      // An exponential glide to or from nothing is an error in every browser.
      expect(Math.min(from, to, peak)).toBeGreaterThan(0)
      expect(peak).toBeLessThanOrEqual(1)
    }
  },
)
