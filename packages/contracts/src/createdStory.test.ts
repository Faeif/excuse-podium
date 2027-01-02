import { describe, expect, it } from 'vitest'
import { advanceStory, startStory } from './branchingStory.ts'
import { CreatedStory, CREATED_STORY_LIMITS as LIMITS } from './createdStory.ts'
import { findStoryProblems } from './createdStoryCheck.ts'
import { compileCreatedStory, playTest, unreachedEndings } from './createdStoryPlay.ts'

const base = {
  locale: 'th',
  title: 'เค้กวันเกิดแม่',
  tagline: 'แมวเห็นทุกอย่าง',
  cast: [{ id: 'mom', name: 'แม่', portrait: 'avatar.f2-cafe', about: 'ใจอ่อนเรื่องแมว' }],
  meters: [{ id: 'trust', label: 'ความเชื่อใจ', start: 0, goal: 3 }],
  scenes: [
    {
      id: 'kitchen',
      name: 'ครัว',
      backdrop: 'backdrop.dorm-kitchen',
      lines: [{ who: 'mom', say: 'เค้กหายไปไหน' }],
      after: {
        kind: 'ask',
        prompt: 'จะตอบยังไง',
        options: [
          { id: 'cat', label: 'แมวกิน', change: { trust: 3 }, next: 'finish' },
          { id: 'run', label: 'วิ่งหนี', next: 'yard' },
        ],
      },
    },
    {
      id: 'yard',
      name: 'หน้าบ้าน',
      backdrop: 'backdrop.temple-fair',
      lines: [{ say: 'แม่วิ่งตามมา' }],
      after: {
        kind: 'ask',
        prompt: 'อธิบายสิ',
        options: [],
        say: {
          to: 'mom',
          believed: { change: { trust: 3 }, next: 'finish' },
          doubted: { change: { trust: -3 }, next: 'kitchen' },
        },
      },
    },
  ],
  endings: [
    {
      id: 'secret',
      title: 'แมวสารภาพ',
      text: 'แมวเรอออกมาเป็นครีม',
      tone: 'secret',
      when: { meters: [{ id: 'trust', min: 3 }], picked: ['cat'] },
    },
    {
      id: 'hug',
      title: 'กอดกัน',
      text: 'แม่ใจอ่อน',
      tone: 'good',
      when: { meters: [{ id: 'trust', min: 3 }] },
    },
    { id: 'dishes', title: 'ล้างจาน', text: 'หนึ่งเดือนเต็ม', tone: 'bad' },
  ],
}
type Draft = typeof base

const story = (patch: Partial<Record<keyof CreatedStory, unknown>> = {}) =>
  CreatedStory.parse({ ...base, ...patch })
const [kitchen, yard] = base.scenes as [Draft['scenes'][number], Draft['scenes'][number]]
const problems = (patch: Partial<Record<keyof CreatedStory, unknown>>) =>
  findStoryProblems(story(patch)).map(({ code, at }) => `${code} ${at}`)

describe('playing a story somebody made', () => {
  const compiled = compileCreatedStory(story())
  const answer = (input: Parameters<typeof advanceStory>[2]) =>
    advanceStory(compiled, advanceStory(compiled, startStory(compiled), { kind: 'next' }), input)

  it('ends at the first ending whose conditions are all met', () => {
    expect(answer({ kind: 'choice', option: 0 }).nodeId).toBe('e-secret')
  })

  it('gives a later ending when the picked answer is missing', () => {
    const inYard = advanceStory(compiled, answer({ kind: 'choice', option: 1 }), { kind: 'next' })
    expect(advanceStory(compiled, inYard, { kind: 'verdict', believed: true }).nodeId).toBe('e-hug')
    expect(advanceStory(compiled, inYard, { kind: 'verdict', believed: false })).toMatchObject({
      nodeId: 's-kitchen',
      bonds: { trust: -3 },
    })
  })

  it('can have a single ending', () => {
    const only = compileCreatedStory(story({ endings: base.endings.slice(2) }))
    const asked = advanceStory(only, startStory(only), { kind: 'next' })
    expect(advanceStory(only, asked, { kind: 'choice', option: 0 }).nodeId).toBe('e-dishes')
  })

  it('plays the lines of an ending before showing it', () => {
    const endings = base.endings.map((ending) =>
      ending.id === 'secret' ? { ...ending, lines: [{ who: 'mom', say: 'แมว!' }] } : ending,
    )
    const withLines = compileCreatedStory(story({ endings }))
    const asked = advanceStory(withLines, startStory(withLines), { kind: 'next' })
    const last = advanceStory(withLines, asked, { kind: 'choice', option: 0 })
    expect(last.nodeId).toBe('x-secret')
    expect(advanceStory(withLines, last, { kind: 'next' }).nodeId).toBe('e-secret')
  })
})

describe('finding what still has to be fixed', () => {
  it('has nothing to say about a finished story', () => {
    expect(findStoryProblems(story())).toEqual([])
  })

  it('keeps a half-written draft but points at the empty parts', () => {
    expect(problems({ title: '', scenes: [{ ...kitchen, lines: [{ say: '' }] }, yard] })).toEqual([
      'empty-text story',
      'empty-text kitchen',
    ])
  })

  it('checks the reply to an answer like any other line', () => {
    const withReply = (reply: unknown) => {
      const [cat, run] = kitchen.after.options
      return problems({
        scenes: [
          { ...kitchen, after: { ...kitchen.after, options: [{ ...cat, reply }, run] } },
          yard,
        ],
      })
    }
    expect(withReply({ who: 'mom', say: 'แมวเราแพ้นมนะ' })).toEqual([])
    expect(withReply({ who: 'mom', say: '' })).toEqual(['empty-text kitchen'])
    expect(withReply({ who: 'dad', say: 'หืม' })).toEqual(['unknown-name kitchen'])
  })

  it('points at a link to a scene that was deleted', () => {
    expect(problems({ scenes: [kitchen] })).toEqual(['missing-target kitchen'])
  })

  it('points at scenes nobody can get to and scenes nobody can leave', () => {
    const island = { ...yard, id: 'island', after: { kind: 'go', next: 'finish' } }
    expect(problems({ scenes: [...base.scenes, island] })).toEqual(['never-reached island'])
    const trap = {
      ...yard,
      after: {
        ...yard.after,
        options: [],
        say: { ...yard.after.say, believed: { next: 'yard' }, doubted: { next: 'yard' } },
      },
    }
    expect(problems({ scenes: [kitchen, trap] })).toEqual(['no-way-out yard'])
  })

  it('refuses scenes that run in a circle without asking anything', () => {
    const a = { ...kitchen, after: { kind: 'go', next: 'yard' } }
    const b = { ...yard, after: { kind: 'go', next: 'kitchen' } }
    expect(problems({ scenes: [a, b], endings: base.endings.slice(1) })).toEqual([
      'endless-loop kitchen',
      'no-way-out kitchen',
      'endless-loop yard',
      'no-way-out yard',
    ])
  })

  it('refuses a question with one answer, or with every answer locked', () => {
    const ask = (options: unknown[]) => ({ ...kitchen, after: { ...kitchen.after, options } })
    const [cat, run] = kitchen.after.options
    expect(problems({ scenes: [ask([cat]), yard] })).toContain('needs-answers kitchen')
    const needs = { meters: [{ id: 'trust', min: 2 }] }
    expect(
      problems({
        scenes: [
          ask([
            { ...cat, needs },
            { ...run, needs },
          ]),
          yard,
        ],
      }),
    ).toEqual(['all-locked kitchen'])
  })

  it('needs one last ending that always fits', () => {
    expect(problems({ endings: base.endings.slice(0, 2) })).toEqual(['needs-fallback hug'])
    const [secret, hug, dishes] = base.endings
    expect(problems({ endings: [dishes, secret, hug] })).toContain('needs-fallback hug')
  })

  it('refuses names that are not in the story, and two things with one name', () => {
    expect(problems({ meters: [] })).toContain('unknown-name kitchen')
    expect(problems({ scenes: [kitchen, yard, yard] })).toContain('same-name yard')
    const meters = [{ ...base.meters[0], id: 'mom' }]
    expect(problems({ meters })).toContain('same-name mom')
  })

  it('needs a mission word when only the words decide', () => {
    expect(problems({ rules: { judge: 'words' } })).toEqual(['needs-words story'])
    expect(problems({ rules: { judge: 'words' }, words: { must: ['แมว'], banned: [] } })).toEqual(
      [],
    )
  })
})

describe('checking the endings', () => {
  it('names an ending no playthrough can reach', () => {
    expect(unreachedEndings(story())).toEqual([])
    const [secret, hug, dishes] = base.endings
    const endings = [
      secret,
      { ...hug, when: { picked: ['cat'], meters: [{ id: 'trust', max: -8 }] } },
      dishes,
    ]
    expect(unreachedEndings(story({ endings }))).toEqual(['hug'])
  })

  it('says it cannot tell when the story is too big to try everything', () => {
    expect(unreachedEndings(story(), 2)).toBeNull()
  })
})

describe('the biggest story a creator can save', () => {
  it('can still be played', () => {
    const full = (max: number) => 'ก'.repeat(max)
    const { cast, meters, scenes, endings, lines, options, words } = LIMITS
    const many = <T>(count: number, make: (i: number) => T) =>
      Array.from({ length: count }, (_, i) => make(i))
    const say = { who: 'c0', say: full(LIMITS.say) }
    const next = (i: number) => (i + 1 < scenes ? `s${i + 1}` : 'finish')
    const change = Object.fromEntries(many(meters, (i) => [`m${i}`, 1]))
    const when = {
      meters: many(meters, (i) => ({ id: `m${i}`, min: 1 })),
      picked: ['o0-0', 'o1-0', 'o2-0'],
    }
    const biggest = story({
      title: full(LIMITS.title),
      tagline: full(LIMITS.tagline),
      cast: many(cast, (i) => ({
        ...base.cast[0],
        id: `c${i}`,
        name: full(LIMITS.name),
        about: full(LIMITS.about),
        secret: full(LIMITS.about),
      })),
      meters: many(meters, (i) => ({ id: `m${i}`, label: full(LIMITS.name), start: 0, goal: 10 })),
      scenes: many(scenes, (i) => ({
        ...kitchen,
        id: `s${i}`,
        name: full(LIMITS.name),
        lines: many(lines, () => say),
        after: {
          kind: 'ask',
          prompt: full(LIMITS.say),
          options: many(options, (o) => ({
            id: `o${i}-${o}`,
            label: full(LIMITS.label),
            change,
            next: next(i),
            ...(o > 0 && { needs: when }),
          })),
          say: {
            to: 'c0',
            believed: { change, next: next(i) },
            doubted: { change, next: next(i) },
          },
        },
      })),
      endings: many(endings, (i) => ({
        ...base.endings[0],
        id: `e${i}`,
        title: full(LIMITS.title),
        text: full(LIMITS.say),
        lines: many(lines, () => say),
        when: i + 1 < endings ? when : undefined,
      })),
      words: {
        must: many(words, () => full(LIMITS.word)),
        banned: many(words, () => full(LIMITS.word)),
      },
    })
    expect(findStoryProblems(biggest)).toEqual([])
    expect(compileCreatedStory(biggest).nodes).toHaveLength(scenes * 2 + 1 + endings * 2)
    expect(Buffer.byteLength(JSON.stringify(biggest))).toBeLessThan(3_000_000)
  })
})

describe('things in a scene', () => {
  const shoe = {
    id: 'shoe',
    name: 'รองเท้าแตะ',
    asset: 'prop.flip-flop',
    x: 30,
    y: 90,
    size: 8,
    note: 'เปื้อนครีมเค้ก',
  }
  const options = [
    { id: 'cat', label: 'แมวกิน', next: 'finish' },
    { id: 'show', label: 'ชูรองเท้า', needs: { found: ['shoe'] }, next: 'finish' },
  ]
  const scenes = (thing: object, found = ['shoe']) => [
    {
      ...kitchen,
      things: [thing],
      after: {
        ...kitchen.after,
        options: options.map((option) => (option.needs ? { ...option, needs: { found } } : option)),
      },
    },
  ]
  const endings = [
    { id: 'caught', title: 'จับได้', text: 'ครีมอยู่ที่รองเท้า', tone: 'good', when: { found: ['shoe'] } },
    { id: 'lost', title: 'ไม่รู้ใครกิน', text: 'เค้กก็ยังหาย', tone: 'bad' },
  ]

  it('opens an answer and an ending once it is found', () => {
    expect(problems({ scenes: scenes(shoe), endings })).toEqual([])
    const graph = compileCreatedStory(story({ scenes: scenes(shoe), endings }))
    const before = advanceStory(graph, startStory(graph), { kind: 'next' })
    expect(() => advanceStory(graph, before, { kind: 'choice', option: 1 })).toThrow()
    const found = { ...before, clues: ['shoe'] }
    expect(advanceStory(graph, found, { kind: 'choice', option: 1 }).nodeId).toBe('e-caught')
    expect(advanceStory(graph, before, { kind: 'choice', option: 0 }).nodeId).toBe('e-lost')
  })

  it('counts as reachable for whoever tries every way through', () => {
    expect(unreachedEndings(story({ scenes: scenes(shoe), endings }))).toEqual([])
    const { endings: shares } = playTest(story({ scenes: scenes(shoe), endings }), 200)
    expect(shares.every(({ share }) => share > 0)).toBe(true)
  })

  it('has to exist, and to tell something, before anything can depend on it', () => {
    expect(problems({ scenes: scenes({ ...shoe, note: '' }), endings })).toContain(
      'nothing-to-find kitchen',
    )
    expect(problems({ scenes: scenes(shoe, ['ghost']), endings })).toContain('unknown-name kitchen')
  })

  it('compiles cast members with fullProfile and creator-only metadata without throwing', () => {
    const rich = story({
      cast: [
        {
          id: 'mom',
          name: 'แม่',
          portrait: 'cast.mom.neutral',
          about: 'อยากรู้ว่าใครกินเค้ก',
          secret: '',
          fullProfile: 'รายละเอียดตัวละครแบบยาวสำหรับ AI Director',
          speechExamples: ['ใครกินเค้ก?'],
          stressResponse: 'fight',
          tensions: [],
          outfitSprites: { default: { neutral: ['cast.mom.neutral'] } },
        },
      ],
    })
    const graph = compileCreatedStory(rich)
    expect(graph.cast[0]?.id).toBe('mom')
    expect(unreachedEndings(rich)).toEqual([])
  })
})
