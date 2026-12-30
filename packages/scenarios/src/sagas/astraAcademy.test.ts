import { auditSagaGraph, SagaSpec } from '@ep/contracts'
import { describe, expect, test } from 'vitest'
import manifest from '../../../assets/manifest.json' with { type: 'json' }
import {
  ASTRA_ACADEMY_PUBLIC_EPISODE,
  ASTRA_ACADEMY_SAGA,
  ASTRA_ACADEMY_SUMMARY,
} from './astraAcademy.ts'

const ASSET_KEYS = new Set(Object.keys(manifest))

describe('Flagship 60-Node Saga: Astra Blade Academy', () => {
  test('passes strict SagaSpec schema and deterministic DAG audit with 60/60 reachable nodes and 10 endings', () => {
    const parsed = SagaSpec.parse(ASTRA_ACADEMY_SAGA)
    const audit = auditSagaGraph(parsed)
    expect(audit.issues).toEqual([])
    expect(audit.ok).toBe(true)
    expect(audit.nodeCount).toBe(60)
    expect(audit.reachableNodes).toBe(60)
    expect(audit.endingCount).toBe(10)
    expect(audit.edgeCount).toBeGreaterThanOrEqual(70)
    expect(parsed.lorebook.length).toBe(30)
  })

  test('every referenced backdrop, cast expression, blink cutout, CG, and cover exists in @ep/assets manifest', () => {
    expect(ASSET_KEYS.has(ASTRA_ACADEMY_SUMMARY.primaryBackdropId)).toBe(true)
    expect(ASSET_KEYS.has(ASTRA_ACADEMY_SUMMARY.leadAssetId)).toBe(true)
    expect(ASSET_KEYS.has(ASTRA_ACADEMY_PUBLIC_EPISODE.secondaryBackdropId)).toBe(true)

    for (const voice of Object.values(ASTRA_ACADEMY_SAGA.castVoices)) {
      for (const assetId of Object.values(voice.expressionAssets)) {
        expect(ASSET_KEYS.has(assetId), `missing cast asset ${assetId}`).toBe(true)
      }
      if (voice.blinkAssetId) {
        expect(
          ASSET_KEYS.has(voice.blinkAssetId),
          `missing blink asset ${voice.blinkAssetId}`,
        ).toBe(true)
      }
    }

    for (const node of ASTRA_ACADEMY_SAGA.eventGraph.nodes) {
      expect(ASSET_KEYS.has(node.defaultBackdrop), `missing backdrop ${node.defaultBackdrop}`).toBe(
        true,
      )
    }

    for (const cg of ASTRA_ACADEMY_SAGA.eventCgs) {
      expect(ASSET_KEYS.has(cg.assetId), `missing CG asset ${cg.assetId}`).toBe(true)
    }
  })
})
