import { CreatedStory } from '@ep/contracts'
import { describe, expect, it } from 'vitest'
import {
  advancePreviewChoice,
  advancePreviewFreeText,
  advancePreviewMechanic,
  buildLocalPreviewTurn,
  initialPreviewState,
  isBlankPreviewDraft,
} from './previewRuntime.ts'

const SAMPLE_STORY: CreatedStory = CreatedStory.parse({
  locale: 'en',
  title: 'Rainy Studio',
  tagline: 'Midnight deadline',
  synopsis: 'A storm traps two rivals.',
  genre: 's02-romcom-love',
  remix: true,
  cast: [
    { id: 'rin', name: 'Rin', about: 'Lead architect', portrait: 'character.host' },
    { id: 'thawin', name: 'Thawin', about: 'Rival', portrait: 'character.host' },
  ],
  meters: [{ id: 'trust', label: 'Trust', start: 0, goal: 5 }],
  scenes: [
    {
      id: 'scene-1',
      name: 'Rooftop',
      backdrop: 'backdrop.classroom-r301',
      lines: [{ who: 'rin', say: 'You stayed late.' }],
      after: {
        kind: 'ask',
        prompt: 'How do you reply?',
        options: [
          { id: 'opt-1', label: 'Stay calm', next: 'scene-2', change: { trust: 2 } },
          { id: 'opt-2', label: 'Leave now', next: 'finish' },
        ],
      },
    },
    {
      id: 'scene-2',
      name: 'Archive',
      backdrop: 'backdrop.classroom-r301',
      lines: [{ who: 'thawin', say: 'Check the code.' }],
      after: {
        kind: 'input',
        prompt: 'Enter code',
        caseSensitive: false,
        accepted: ['1234'],
        maxTries: 3,
        correct: { next: 'finish' },
        wrong: { next: 'finish' },
      },
    },
  ],
  endings: [
    {
      id: 'end-good',
      tone: 'good',
      title: 'True Ending',
      text: 'Together at dawn.',
      lines: [{ who: 'rin', say: 'We made it.' }],
    },
  ],
})

describe('previewRuntime (Wave 1)', () => {
  it('appends a 0-coin interactive free-text reaction and ticks primary meter', () => {
    const start = initialPreviewState(SAMPLE_STORY)
    const next = advancePreviewFreeText(
      SAMPLE_STORY,
      start,
      'I never forgot that letter.',
      (name, quote) => `${name} pauses after "${quote}"`,
    )
    expect(next.meters.trust).toBe(1)
    expect(next.deltas.trust).toBe(1)
    expect(next.sandboxExchange?.speakerId).toBe('rin')

    const turn = buildLocalPreviewTurn(SAMPLE_STORY, next, 'empty')
    expect(turn.beats.at(-1)?.say).toContain('I never forgot that letter.')
  })

  it('advances choices and non-choice mechanics cleanly to ending', () => {
    const s0 = initialPreviewState(SAMPLE_STORY)
    const s1 = advancePreviewChoice(SAMPLE_STORY, s0, 0)
    expect(s1.sceneId).toBe('scene-2')
    expect(s1.meters.trust).toBe(2)

    const s2 = advancePreviewMechanic(SAMPLE_STORY, s1, true)
    expect(s2.endingId).toBe('end-good')
  })

  it('hides meters automatically in chat-rp (Soul) viewMode', () => {
    const soulStory: CreatedStory = {
      ...SAMPLE_STORY,
      presentation: {
        viewMode: 'chat-rp',
        castLayout: 'focus',
        hudPreset: 'romance',
        showStatusToast: false,
        reduceProtagonistSpeech: true,
        enableDice: false,
        protagonistMode: 'custom',
        storyAiTier: 'balanced',
      },
    }
    const turn = buildLocalPreviewTurn(soulStory, initialPreviewState(soulStory), 'empty')
    expect(turn.meters).toHaveLength(0)
  })

  it('never emits dummy arrow choice options on go-scenes and detects blank drafts', () => {
    const blank: CreatedStory = {
      ...SAMPLE_STORY,
      title: '',
      tagline: '',
      scenes: [
        {
          id: 'scene-1',
          name: 'Opening',
          backdrop: 'backdrop.classroom-r301',
          lines: [{ say: '' }],
          after: { kind: 'go', next: 'finish' },
        },
      ],
    }
    expect(isBlankPreviewDraft(blank)).toBe(true)
    expect(isBlankPreviewDraft(SAMPLE_STORY)).toBe(false)
    const turn = buildLocalPreviewTurn(blank, initialPreviewState(blank), 'empty')
    expect(turn.next.kind === 'answer' ? turn.next.options : []).toHaveLength(0)
  })
})
