import { describe, expect, test } from 'vitest'
import { stagesIn } from '../../src/content.ts'
import {
  getEffectiveTransitionDurationMs,
  MAX_PACK_TRANSITION_MS,
  REDUCED_TRANSITION_MS,
  resolvePackTransition,
} from '../../src/stage/PackTransition.tsx'

describe('PackTransition resolver & prefers-reduced-motion bounds (#36 AI-06)', () => {
  test('resolves a unique <= 1.2s transition for all 5 official stages and supports UGC overrides', () => {
    const styles = new Set<string>()
    for (const stage of stagesIn('th')) {
      const cfg = resolvePackTransition(stage.spec.id)
      styles.add(cfg.style)
      expect(getEffectiveTransitionDurationMs(cfg, false)).toBeLessThanOrEqual(
        MAX_PACK_TRANSITION_MS,
      )
      expect(getEffectiveTransitionDurationMs(cfg, true)).toBeLessThanOrEqual(REDUCED_TRANSITION_MS)
    }
    // All 5 built-in stages have distinct visual transitions
    expect(styles.size).toBe(5)

    // Custom UGC stage gets clean default + supports customStyle override
    const ugcDefault = resolvePackTransition('ugc-space-station')
    expect(ugcDefault.durationMs).toBeLessThanOrEqual(MAX_PACK_TRANSITION_MS)
    expect(resolvePackTransition('ugc-space-station', 'sakura-wipe').style).toBe('sakura-wipe')
  })
})
