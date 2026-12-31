import { auditSagaGraph } from '@ep/contracts'
import { describe, expect, it } from 'vitest'
import { getSoloStory } from '../soloStory.ts'
import {
  getCatalogSagaById,
  getCatalogSagaPublicEpisode,
  listCatalogSagaIds,
  listCatalogSagaSummaries,
} from './index.ts'

describe('All 9 Flagship Sagas (Astra + 8 Romance Sagas) — Graph & Integrity Gate', () => {
  it('registers all 9 flagship sagas with >= 50 nodes, >= 8 endings, >= 3 routes, and allowRemix: false', () => {
    const ids = listCatalogSagaIds()
    expect(ids).toHaveLength(9)
    expect(listCatalogSagaSummaries()).toHaveLength(9)

    for (const id of ids) {
      const spec = getCatalogSagaById(id)
      expect(spec, `${id} spec`).toBeDefined()
      if (!spec) continue
      const audit = auditSagaGraph(spec)
      expect(
        audit.ok,
        `${id} audit failed: ${JSON.stringify(audit.issues.filter((i) => i.severity === 'error'))}`,
      ).toBe(true)
      expect(audit.nodeCount, `${id} nodeCount`).toBeGreaterThanOrEqual(50)
      expect(audit.endingCount, `${id} endingCount`).toBeGreaterThanOrEqual(8)
      expect(spec.worldBible.openings?.length ?? 0, `${id} openings`).toBeGreaterThanOrEqual(3)
      expect(spec.worldBible.commands?.length ?? 0, `${id} commands`).toBeGreaterThanOrEqual(6)

      const ep = getCatalogSagaPublicEpisode(id)
      expect(ep?.allowRemix, `${id} allowRemix`).toBe(false)
      expect(ep?.playModes, `${id} playModes`).toEqual(['solo'])

      // Verify DM Inbox bridge works for every character in TH and EN
      expect(getSoloStory(id, 'th')?.cast.length, `${id} DM TH`).toBeGreaterThanOrEqual(4)
      expect(getSoloStory(id, 'en')?.cast.length, `${id} DM EN`).toBeGreaterThanOrEqual(4)
    }
  })
})
