import { describe, expect, it } from 'vitest'
import { CreatedStory } from './createdStory.ts'
import {
  autoArrangeSceneThings,
  autoArrangeStageStand,
  findStageLayoutIssues,
} from './stageLayoutCheck.ts'

const BASE = CreatedStory.parse({
  locale: 'en',
  title: 'Safe Zone Check',
  tagline: 'Testing stage layout linter',
  cast: [
    { id: 'rin', name: 'Rin', about: 'Lead', portrait: 'character.host' },
    { id: 'kai', name: 'Kai', about: 'Rival', portrait: 'character.host' },
  ],
  meters: [{ id: 'trust', label: 'Trust', start: 0, goal: 5 }],
  scenes: [
    {
      id: 'scene-1',
      name: 'Hallway',
      backdrop: 'backdrop.classroom-r301',
      things: [
        {
          id: 'clue-top',
          name: 'Top Badge',
          asset: 'backdrop.classroom-r301',
          note: 'Hidden in HUD',
          x: 50,
          y: 6,
          size: 16,
          act: 'look',
        },
        {
          id: 'clue-bottom',
          name: 'Floor Key',
          asset: 'backdrop.classroom-r301',
          note: 'Hidden behind dialogue',
          x: 3,
          y: 88,
          size: 16,
          act: 'look',
        },
      ],
      lines: [
        {
          who: 'rin',
          say: 'Watch out!',
          stage: {
            stand: [
              { who: 'rin', spot: 'centre' },
              { who: 'kai', spot: 'centre' },
            ],
          },
        },
      ],
      after: { kind: 'go', next: 'finish' },
    },
  ],
  endings: [
    {
      id: 'end-1',
      tone: 'good',
      title: 'Done',
      text: 'All clear.',
      lines: [{ say: 'Done' }],
    },
  ],
})

describe('stageLayoutCheck (Wave 2)', () => {
  it('flags HUD overlap, dialogue overlap, edge clip, and duplicate standing spot', () => {
    const issues = findStageLayoutIssues(BASE)
    const codes = issues.map((i) => i.code)
    expect(codes).toContain('thing-in-top-hud')
    expect(codes).toContain('thing-behind-dialogue')
    expect(codes).toContain('thing-edge-clipped')
    expect(codes).toContain('duplicate-stand-spot')
  })

  it('auto-arranges things and stand spots to zero layout issues', () => {
    const fixed: CreatedStory = {
      ...BASE,
      scenes: BASE.scenes.map((sc) => ({
        ...sc,
        things: autoArrangeSceneThings(sc.things ?? []),
        lines: sc.lines.map((ln) => ({
          ...ln,
          stage: { ...ln.stage, stand: autoArrangeStageStand(['rin', 'kai']) },
        })),
      })),
    }
    expect(findStageLayoutIssues(fixed)).toHaveLength(0)
  })
})
