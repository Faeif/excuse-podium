import { describe, expect, it } from 'vitest'
import { advanceStory, BranchingStory, checkStory, startStory } from './branchingStory.ts'

const base = {
  id: 'late-night',
  genre: 'school',
  title: 'กลับดึก',
  hook: 'รองเท้าเปื้อนทราย',
  premise: 'แม่นั่งรออยู่ในความมืด',
  you: { name: 'นัท', role: 'ลูกคนเล็ก', goal: 'ขึ้นห้องโดยไม่โดนจับได้' },
  cast: [
    { id: 'mom', name: 'แม่', relation: 'แม่', want: 'ความจริง', secret: 'เคยหนีเที่ยวเหมือนกัน', bond: 0 },
  ],
  places: [{ id: 'home', name: 'บ้าน', backdrop: 'backdrop.dorm-night' }],
  clues: [{ id: 'sand', text: 'ทรายที่รองเท้า' }],
  start: 'door',
  nodes: [
    {
      id: 'door',
      kind: 'scene',
      place: 'home',
      lines: [{ who: 'mom', say: 'ไปไหนมา' }],
      next: 'pick',
    },
    {
      id: 'pick',
      kind: 'choice',
      prompt: 'ทำยังไงดี',
      options: [
        { label: 'ก้มดูรองเท้า', effect: { clue: 'sand' }, next: 'talk' },
        { label: 'ยิ้มสู้', effect: { bond: { mom: 1 } }, next: 'talk' },
        { label: 'ปัดทรายทิ้ง', needs: { clue: 'sand' }, next: 'talk' },
      ],
    },
    {
      id: 'talk',
      kind: 'speak',
      to: 'mom',
      prompt: 'อธิบายให้แม่ฟัง',
      believed: { effect: { bond: { mom: 2 } }, next: 'gate' },
      doubted: { effect: { bond: { mom: -1 } }, next: 'gate' },
    },
    {
      id: 'gate',
      kind: 'gate',
      routes: [{ when: { bond: { who: 'mom', min: 3 } }, next: 'hug' }],
      otherwise: 'busted',
    },
    { id: 'hug', kind: 'ending', tone: 'good', title: 'กอดกัน', text: 'แม่หัวเราะ' },
    { id: 'busted', kind: 'ending', tone: 'bad', title: 'โดนจับได้', text: 'กักบริเวณ' },
  ],
}

const story = BranchingStory.parse(base)
const withNodes = (nodes: unknown[]) => BranchingStory.parse({ ...base, nodes })

describe('playing a story', () => {
  const play = (option: number, believed: boolean) => {
    const talk = advanceStory(story, advanceStory(story, startStory(story), { kind: 'next' }), {
      kind: 'choice',
      option,
    })
    return advanceStory(story, talk, { kind: 'verdict', believed })
  }

  it('reaches a different ending depending on choices and on being believed', () => {
    expect(play(1, true).nodeId).toBe('hug')
    expect(play(0, true).nodeId).toBe('busted')
    expect(play(1, false).nodeId).toBe('busted')
  })

  it('remembers clues and relationships', () => {
    expect(play(0, true)).toMatchObject({ clues: ['sand'], bonds: { mom: 2 } })
  })

  it('refuses a locked option, a wrong kind of input and playing past the end', () => {
    const pick = advanceStory(story, startStory(story), { kind: 'next' })
    expect(() => advanceStory(story, pick, { kind: 'choice', option: 2 })).toThrow(RangeError)
    expect(() => advanceStory(story, pick, { kind: 'choice', option: 9 })).toThrow(RangeError)
    expect(() => advanceStory(story, pick, { kind: 'next' })).toThrow(RangeError)
    expect(() => advanceStory(story, play(1, true), { kind: 'next' })).toThrow(RangeError)
  })
})

describe('checking a story', () => {
  it('lists the endings that some real playthrough reaches', () => {
    expect(checkStory(story)).toEqual({ errors: [], endings: ['busted', 'hug'] })
  })

  it('reports an ending whose conditions can never be met', () => {
    const nodes = base.nodes.map((node) =>
      node.kind === 'gate'
        ? { ...node, routes: [{ when: { bond: { who: 'mom', min: 5 } }, next: 'hug' }] }
        : node,
    )
    expect(checkStory(withNodes(nodes)).errors).toEqual(['never reached: hug'])
  })

  it('reports links to things that do not exist', () => {
    const nodes = base.nodes.map((node) =>
      node.id === 'door' ? { ...node, next: 'nowhere' } : node,
    )
    expect(checkStory(withNodes(nodes)).errors).toContain('door: unknown node nowhere')
  })

  it('reports a player stuck in a loop or with every option locked', () => {
    const loop = [
      { ...base.nodes[0], next: 'door2' },
      { ...base.nodes[0], id: 'door2', next: 'door' },
    ]
    expect(checkStory(withNodes(loop)).errors).toContain('no way to finish from: door')
    const locked = base.nodes.map((node) =>
      node.kind === 'choice' ? { ...node, options: [2, 2].map((i) => node.options?.[i]) } : node,
    )
    expect(checkStory(withNodes(locked)).errors).toContain('no way to finish from: pick')
  })

  it('allows a loop that has a way out', () => {
    const nodes = base.nodes.map((node) =>
      node.id === 'talk'
        ? { ...node, doubted: { effect: { bond: { mom: -1 } }, next: 'pick' } }
        : node,
    )
    expect(checkStory(withNodes(nodes)).errors).toEqual([])
  })
})
