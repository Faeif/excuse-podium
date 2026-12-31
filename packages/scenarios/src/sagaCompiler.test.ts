import { auditSagaGraph } from '@ep/contracts'
import { describe, expect, it } from 'vitest'
import { getAnyCatalogSagaSpec, listAllCompiledCatalogSagaIds } from './sagaCompiler.ts'

describe('Universal SagaCompiler — all 136 existing stories + Astra compile to valid SagaSpecs', () => {
  it('compiles every single Unchained World and Classic Episode with auditSagaGraph().ok === true', () => {
    const ids = listAllCompiledCatalogSagaIds()
    expect(ids.length).toBeGreaterThanOrEqual(136)

    for (const id of ids) {
      const th = getAnyCatalogSagaSpec(id, 'th')
      expect(th, `${id} th spec`).not.toBeNull()
      if (!th) continue
      const auditTh = auditSagaGraph(th)
      expect(
        auditTh.ok,
        `${id} TH audit failed: ${JSON.stringify(auditTh.issues.filter((i) => i.severity === 'error'))}`,
      ).toBe(true)

      const en = getAnyCatalogSagaSpec(id, 'en')
      expect(en, `${id} en spec`).not.toBeNull()
      if (!en) continue
      const auditEn = auditSagaGraph(en)
      expect(
        auditEn.ok,
        `${id} EN audit failed: ${JSON.stringify(auditEn.issues.filter((i) => i.severity === 'error'))}`,
      ).toBe(true)
    }
  })

  it('always returns the hand-authored 60-node Astra Academy Saga spec untouched', () => {
    const astra = getAnyCatalogSagaSpec('saga-01-astra-academy', 'th')
    expect(astra?.eventGraph.nodes.length).toBe(60)
    expect(astra?.worldBible.openings?.length).toBe(4)
  })
})
