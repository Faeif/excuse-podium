import { getCatalogSagaById, getCatalogSagaPublicEpisode, listCatalogSagaIds } from '@ep/scenarios'
import { describe, expect, it } from 'vitest'
import { createInMemorySagaStore } from '../adapters/sagaStore.ts'
import { assembleSagaPrompt, runStreamingSagaTurn } from './sagaDirector.ts'

describe('live saga hudMeters & Act 1 i18n parity', () => {
  it('applies and clamps stateDelta.hudMeters from AI Director stream', async () => {
    const spec = getCatalogSagaById('saga-02-velvet-contract')
    if (!spec) throw new Error('saga-02-velvet-contract missing')
    const store = createInMemorySagaStore()
    const session = await store.createSession({
      userId: 'u-test',
      storyKind: 'catalog',
      storyId: 'saga-02-velvet-contract',
      startNodeId: spec.eventGraph.startNodeId,
      worldClockMin: 1140,
      hudMeters: { cover: 55, press: 20 },
      persona: { name: 'Tester' },
      modelTier: 'aurora',
    })

    const firstNode = spec.eventGraph.nodes[0]
    if (!firstNode) throw new Error('missing start node')
    const prompt = assembleSagaPrompt({
      spec,
      session,
      currentNode: firstNode,
      nextCandidates: spec.eventGraph.nodes.slice(1, 3),
      mustAdvance: false,
      recentFrames: [],
      actionText: 'Sign calmly',
      locale: 'en',
      contentLocale: 'ko',
    })
    expect(prompt.dynamicSuffix).toContain('cover (Cover): 55/100')
    expect(prompt.dynamicSuffix).toContain('press (Press Risk): 20/100')

    // Mock OpenRouter SSE stream returning two beats + turn_end with hudMeters deltas
    const sse = [
      'data: {"choices":[{"delta":{"content":"{\\"t\\":\\"beat\\",\\"kind\\":\\"narration\\",\\"text\\":\\"The room went silent beneath Bangkok neon lights.\\"}\\n"}}]}\n\n',
      'data: {"choices":[{"delta":{"content":"{\\"t\\":\\"beat\\",\\"kind\\":\\"narration\\",\\"text\\":\\"Camera flashes blinked softly behind the velvet glass.\\"}\\n"}}]}\n\n',
      'data: {"choices":[{"delta":{"content":"{\\"t\\":\\"turn_end\\",\\"choices\\":[{\\"tone\\":\\"cool\\",\\"label\\":\\"Smile for the lens\\"}],\\"stateDelta\\":{\\"timeAdvanceMin\\":15,\\"expDelta\\":10,\\"affinities\\":{},\\"hudMeters\\":{\\"cover\\":12,\\"press\\":-99}}}\\n"}}]}\n\n',
      'data: [DONE]\n\n',
    ].join('')

    const res = await runStreamingSagaTurn(
      {
        spec,
        session,
        recentFrames: [],
        request: {
          locale: 'en',
          contentLocale: 'ko',
          modelTier: 'aurora',
          action: { kind: 'freeform', text: 'Hold the pen steadily.' },
        },
        modelTier: 'aurora',
      },
      {
        apiKey: 'mock-key',
        fetchFn: async () => new Response(sse, { status: 200 }),
        onBeat: () => {},
      },
    )

    expect(res.nextSession.hudMeters?.cover).toBe(67)
    expect(res.nextSession.hudMeters?.press).toBe(0)
  })

  it('provides localized Act 1 previews for all 9 flagship sagas across all 7 non-TH/EN locales', () => {
    const locales = ['id', 'vi', 'es', 'pt-BR', 'zh-TW', 'ko', 'ja']
    for (const id of listCatalogSagaIds()) {
      const ep = getCatalogSagaPublicEpisode(id)
      expect(ep, id).not.toBeNull()
      for (const loc of locales) {
        const entry = ep?.localized?.[loc]
        expect(entry?.title, `${id}.${loc}.title`).toBeTruthy()
        expect(entry?.hook, `${id}.${loc}.hook`).toBeTruthy()
        expect(entry?.trope, `${id}.${loc}.trope`).toBeTruthy()
        expect(entry?.initialStatus, `${id}.${loc}.initialStatus`).toBeTruthy()
        expect(entry?.act1Header, `${id}.${loc}.act1Header`).toBeTruthy()
        expect(entry?.act1Desc, `${id}.${loc}.act1Desc`).toBeTruthy()
        expect(entry?.act1LeadLine, `${id}.${loc}.act1LeadLine`).toBeTruthy()
      }
    }
  })
})
