import type { LogoId } from './logoPaths.ts'

export interface Maker {
  id: string
  name: string
  logo: LogoId | null
}

/** Best known first, which is also the order they are listed in. */
const KNOWN: readonly { ids: readonly string[]; name: string; logo: LogoId }[] = [
  { ids: ['anthropic'], name: 'Claude', logo: 'claude' },
  { ids: ['openai'], name: 'OpenAI', logo: 'openai' },
  { ids: ['google'], name: 'Gemini', logo: 'gemini' },
  { ids: ['deepseek'], name: 'DeepSeek', logo: 'deepseek' },
  { ids: ['qwen'], name: 'Qwen', logo: 'qwen' },
  { ids: ['x-ai'], name: 'Grok', logo: 'grok' },
  { ids: ['moonshotai'], name: 'Kimi', logo: 'kimi' },
  { ids: ['z-ai'], name: 'Z.ai', logo: 'zai' },
  { ids: ['meta', 'meta-llama'], name: 'Meta', logo: 'meta' },
  { ids: ['mistralai'], name: 'Mistral', logo: 'mistral' },
  { ids: ['bytedance-seed', 'bytedance'], name: 'ByteDance', logo: 'bytedance' },
  { ids: ['minimax'], name: 'MiniMax', logo: 'minimax' },
  { ids: ['nvidia'], name: 'NVIDIA', logo: 'nvidia' },
  { ids: ['amazon'], name: 'Amazon Nova', logo: 'nova' },
  { ids: ['cohere'], name: 'Cohere', logo: 'cohere' },
  { ids: ['xiaomi'], name: 'Xiaomi', logo: 'xiaomimimo' },
  { ids: ['tencent'], name: 'Tencent', logo: 'tencent' },
  { ids: ['stepfun'], name: 'StepFun', logo: 'stepfun' },
  { ids: ['baidu'], name: 'Baidu', logo: 'baidu' },
  { ids: ['microsoft'], name: 'Microsoft', logo: 'microsoft' },
  { ids: ['ibm-granite'], name: 'IBM', logo: 'ibm' },
  { ids: ['perplexity'], name: 'Perplexity', logo: 'perplexity' },
  { ids: ['liquid'], name: 'Liquid', logo: 'liquid' },
  { ids: ['upstage'], name: 'Upstage', logo: 'upstage' },
  { ids: ['openrouter'], name: 'OpenRouter', logo: 'openrouter' },
]
const MAKERS = new Map(
  KNOWN.flatMap(({ ids, name, logo }) =>
    ids.map((id) => [id, { id: ids[0] as string, name, logo }] as const),
  ),
)

/** Who makes a model, by the first part of its id. */
export function makerOf(model: { id: string; name: string }): Maker {
  const id = model.id.replace(/^~/, '').split('/')[0] ?? ''
  const [, named] = /^([^:]+): /.exec(model.name) ?? []
  return MAKERS.get(id) ?? { id, name: named ?? model.name, logo: null }
}

export const nameOnly = (name: string) => name.replace(/^[^:]+: /, '')

/** The makers of these models, the ones people know first. */
export function makersOf(models: readonly { id: string; name: string }[]) {
  const counts = new Map<string, Maker & { count: number }>()
  for (const model of models) {
    const maker = makerOf(model)
    counts.set(maker.id, { ...maker, count: (counts.get(maker.id)?.count ?? 0) + 1 })
  }
  const rank = (id: string) => {
    const at = KNOWN.findIndex(({ ids }) => ids[0] === id)
    return at < 0 ? KNOWN.length : at
  }
  return [...counts.values()].toSorted((a, b) => rank(a.id) - rank(b.id) || b.count - a.count)
}

const SITES: readonly [RegExp, LogoId][] = [
  [/(^|\.)(claude\.(ai|com)|anthropic\.com)$/, 'claude'],
  [/(^|\.)(chatgpt|openai)\.com$/, 'openai'],
  [/(^|\.)google\.com$/, 'gemini'],
]

/** By where an app lives and never by what it calls itself, which nobody has checked. */
export const logoOfSite = (site: string): LogoId =>
  SITES.find(([address]) => address.test(site.replace(/:\d+$/, '')))?.[1] ?? 'mcp'
