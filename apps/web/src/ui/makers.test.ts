import { expect, test } from 'vitest'
import { logoOfSite, makerOf, makersOf } from './makers.ts'

test('one maker under two names is one maker, and an unknown one keeps its own name', () => {
  const models = [
    { id: 'tbc/mischief-1', name: 'TBC: mischief 1' },
    { id: 'meta-llama/llama-4', name: 'Meta: Llama 4' },
    { id: 'meta/muse', name: 'Meta: Muse' },
    { id: 'anthropic/claude-opus-5.6', name: 'Anthropic: Claude Opus 5.6' },
  ]
  expect(makersOf(models).map(({ name, count }) => [name, count])).toEqual([
    ['Claude', 1],
    ['Meta', 2],
    ['TBC', 1],
  ])
  expect(makerOf(models[0] as (typeof models)[0]).logo).toBeNull()
})

test('an app only gets a logo for the place it really lives at', () => {
  expect(logoOfSite('claude.ai')).toBe('claude')
  expect(logoOfSite('www.chatgpt.com')).toBe('openai')
  for (const site of ['claude.ai.evil.example', 'notclaude.ai', 'localhost:4312'])
    expect(logoOfSite(site)).toBe('mcp')
})
