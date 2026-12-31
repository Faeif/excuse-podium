import { describe, expect, test } from 'vitest'
import { FINISH } from './createdStory.ts'
import { ADDON_COINS, evaluateProductionQuality, quoteBuildCoins } from './storyAudit.ts'
import { blankStory } from './storyEdit.ts'

describe('Creator Studio v4.0 pricing & production audit', () => {
  test('quoteBuildCoins computes deterministic fixed-price packages + add-ons', () => {
    expect(
      quoteBuildCoins({
        packageId: 'manual',
        extraCast: 0,
        extraCgs: 0,
        customBackdrops: 0,
        includeCutscene: false,
        mode: 'instant',
        isSoulOnly: false,
      }),
    ).toBe(0)

    expect(
      quoteBuildCoins({
        packageId: 'quick-2d',
        extraCast: 0,
        extraCgs: 0,
        customBackdrops: 0,
        includeCutscene: false,
        mode: 'instant',
        isSoulOnly: false,
      }),
    ).toBe(100)

    expect(
      quoteBuildCoins({
        packageId: 'procedural',
        extraCast: 0,
        extraCgs: 0,
        customBackdrops: 0,
        includeCutscene: false,
        mode: 'instant',
        isSoulOnly: false,
      }),
    ).toBe(30)

    expect(
      quoteBuildCoins({
        packageId: 'custom-ref',
        extraCast: 2,
        extraCgs: 1,
        customBackdrops: 1,
        includeCutscene: true,
        mode: 'instant',
        isSoulOnly: false,
      }),
    ).toBe(
      220 +
        2 * ADDON_COINS.extraCast +
        ADDON_COINS.extraCg +
        ADDON_COINS.customBackdrop +
        ADDON_COINS.cutsceneClip,
    )

    expect(
      quoteBuildCoins({
        packageId: 'quick-2d',
        extraCast: 0,
        extraCgs: 0,
        customBackdrops: 0,
        includeCutscene: false,
        mode: 'expand_arc',
        isSoulOnly: false,
      }),
    ).toBe(ADDON_COINS.expandArc6)

    expect(
      quoteBuildCoins({
        packageId: 'quick-2d',
        extraCast: 0,
        extraCgs: 0,
        customBackdrops: 0,
        includeCutscene: false,
        mode: 'instant',
        isSoulOnly: true,
      }),
    ).toBe(50)
  })

  test('evaluateProductionQuality scores a rich episode >= 80 and passes graph validation', () => {
    const story = blankStory('en', {
      scene: 'Prologue',
      lead: 'Lyra',
      meter: 'Bond',
    })
    story.title = 'Midnight Umbrella at Gate Four'
    story.tagline = 'Three years after vanishing, your first love returns as your boss.'
    story.synopsis =
      'An atmospheric romance drama set in a rainy glass tower where unspoken memories collide with corporate stakes.'
    story.genre = 's02-romcom-love'
    story.cover = { backdrop: 'bg.lobby', who: 'lyra' }
    story.cast = [
      {
        id: 'lyra',
        name: 'Lyra',
        about: 'Composed senior architect hiding an old letter.',
        portrait: 'char.lyra',
        outfitSprites: { default: { neutral: ['char.lyra'], happy: ['char.lyra.happy'] } },
      },
      {
        id: 'ren',
        name: 'Ren',
        about: 'Ambitious rival designer.',
        portrait: 'char.ren',
      },
    ]
    story.scenes[0] = {
      id: 'scene-1',
      name: 'Rainy Lobby',
      backdrop: 'bg.lobby',
      lines: [{ who: 'lyra', say: 'You still carry the same umbrella.' }],
      after: {
        kind: 'ask',
        prompt: 'How do you reply?',
        options: [
          {
            id: 'opt-1',
            label: 'Step closer',
            change: { 'meter-1': 6 },
            next: FINISH,
          },
          {
            id: 'opt-2',
            label: 'Stay formal',
            change: { 'meter-1': -4 },
            next: FINISH,
          },
        ],
      },
    }
    story.meters = [{ id: 'meter-1', label: 'Bond', start: 0, goal: 5 }]
    story.endings = [
      {
        id: 'ending-1',
        title: 'Shared Umbrella',
        text: 'You walk into the rain together.',
        tone: 'good',
        lines: [{ who: 'lyra', say: 'I kept it for you.' }],
        when: { meters: [{ id: 'meter-1', min: 4 }], picked: [] },
      },
      {
        id: 'ending-2',
        title: 'Quiet Farewell',
        text: 'The doors close before you speak.',
        tone: 'bad',
        lines: [{ say: 'Rain washes the footsteps away.' }],
      },
    ]
    const makeNode = (
      id: string,
      act: number,
      kind: 'prologue' | 'main' | 'side' | 'ending',
      title: string,
    ) => ({
      id,
      act,
      kind,
      title,
      summary: title,
      directorBrief: `Direct the dramatic beats of ${title}.`,
      exitCriteria: 'Advance when the player completes the scene choice.',
      minTurnsInNode: 1,
      maxTurnsInNode: 4,
      defaultBackdrop: 'bg.lobby',
      timeOfDay: 'noon' as const,
      defaultBgmMood: 'romance' as const,
      allowedCgIds: [] as string[],
      featuredCastIds: ['lyra'],
    })
    story.saga = {
      worldBible: {
        premise: 'Rainy modern architectural firm where old promises resurface.',
        rules: ['Keep emotional tension grounded and warm.'],
        toneTags: ['romance', 'modern'],
        writingStyle: 'romance-slowburn',
        worldClock: { startTime: '18:30', startDayLabel: 'Day 1' },
      },
      castVoices: {
        lyra: {
          id: 'lyra',
          name: 'Lyra',
          archetype: 'Senior architect',
          speechStyle: 'Calm, poised, quietly warm.',
          sampleLines: ['You still carry the same umbrella.'],
          hiddenMotive: 'Kept the unsent letter for three years.',
          voiceId: 'speaker.selena',
          expressionAssets: { neutral: 'char.lyra', happy: 'char.lyra.happy' },
        },
      },
      eventGraph: {
        startNodeId: 'n1',
        nodes: [
          makeNode('n1', 0, 'prologue', 'Rainy Lobby'),
          makeNode('n2', 1, 'main', 'Conference'),
          makeNode('n3', 1, 'main', 'Archive'),
          makeNode('n4', 2, 'main', 'Storm'),
          makeNode('n5', 2, 'side', 'Coffee Break'),
          makeNode('n6', 3, 'ending', 'Shared Umbrella'),
        ],
        edges: [
          { from: 'n1', to: 'n2', conditionHint: 'Accept meeting' },
          { from: 'n2', to: 'n3', conditionHint: 'Check archive' },
          { from: 'n2', to: 'n5', conditionHint: 'Step outside' },
          { from: 'n3', to: 'n4', conditionHint: 'Confront' },
          { from: 'n5', to: 'n4', conditionHint: 'Return upstairs' },
          { from: 'n4', to: 'n6', conditionHint: 'Forgive' },
        ],
      },
      eventCgs: [],
      lorebook: [],
    }

    const report = evaluateProductionQuality(story)
    expect(report.aiAuditPassed).toBe(true)
    expect(report.score).toBeGreaterThanOrEqual(80)
    expect(report.tier === 'explore' || report.tier === 'featured').toBe(true)
  })
})
