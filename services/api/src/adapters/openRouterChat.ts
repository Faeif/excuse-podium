import { z } from 'zod'

const API = 'https://openrouter.ai/api/v1'
const LIST_TIMEOUT_MS = 8_000
const DAY_MS = 24 * 60 * 60_000
/** Less than this cannot hold a story and what was said about it. */
const MIN_CONTEXT = 100_000
/** Only for a reply that broke off before the provider said what it cost. Thai needs many tokens. */
const LETTERS_PER_TOKEN = 2

const Listed = z.object({
  id: z.string(),
  name: z.string(),
  context_length: z.number().nullish(),
  pricing: z.object({ prompt: z.coerce.number(), completion: z.coerce.number() }),
  supported_parameters: z.array(z.string()).nullish(),
})

export interface PricedModel {
  id: string
  name: string
  /** USD per token. */
  input: number
  output: number
}

async function listModels(fetchFn: typeof fetch): Promise<PricedModel[]> {
  const response = await fetchFn(`${API}/models`, { signal: AbortSignal.timeout(LIST_TIMEOUT_MS) })
  if (!response.ok) throw new Error(`model list replied ${response.status}`)
  const { data } = z.object({ data: z.array(z.unknown()) }).parse(await response.json())
  return data.flatMap((entry) => {
    const parsed = Listed.safeParse(entry)
    if (!parsed.success) return []
    const { id, name, pricing, context_length, supported_parameters } = parsed.data
    const isUsable =
      !id.includes(':') &&
      supported_parameters?.includes('tools') &&
      (context_length ?? 0) >= MIN_CONTEXT &&
      pricing.prompt > 0 &&
      pricing.completion > 0
    return isUsable ? [{ id, name, input: pricing.prompt, output: pricing.completion }] : []
  })
}

/** Every model that can work on a story, with today's prices. */
export function modelList(fetchFn: typeof fetch, now: () => number = Date.now) {
  let kept: { models: PricedModel[]; until: number } | undefined
  return async () => {
    if (kept && kept.until > now()) return kept.models
    try {
      kept = { models: await listModels(fetchFn), until: now() + DAY_MS }
    } catch (error) {
      if (!kept) throw error
    }
    return kept.models
  }
}

export interface ToolCall {
  id: string
  name: string
  /** As written by the model, so not always valid JSON. */
  input: string
}
export type ChatMessage =
  | { role: 'system'; content: { type: 'text'; text: string; cache_control?: object }[] }
  | { role: 'user'; content: string }
  | { role: 'assistant'; content: string; tool_calls?: object[] }
  | { role: 'tool'; tool_call_id: string; content: string }

export interface ModelReply {
  text: string
  calls: ToolCall[]
  usd: number
  tokens: { input: number; output: number }
}

const Chunk = z.object({
  error: z.object({ message: z.string() }).optional(),
  choices: z
    .array(
      z.object({
        delta: z
          .object({
            content: z.string().nullish(),
            tool_calls: z
              .array(
                z.object({
                  index: z.number(),
                  id: z.string().nullish(),
                  function: z
                    .object({ name: z.string().nullish(), arguments: z.string().nullish() })
                    .nullish(),
                }),
              )
              .nullish(),
          })
          .nullish(),
      }),
    )
    .default([]),
  usage: z
    .object({
      prompt_tokens: z.number(),
      completion_tokens: z.number(),
      cost: z.number().nullish(),
    })
    .nullish(),
})
type Chunk = z.infer<typeof Chunk>

async function* readChunks(body: ReadableStream<Uint8Array>): AsyncGenerator<Chunk> {
  const decoder = new TextDecoder()
  let rest = ''
  for await (const bytes of body) {
    const lines = (rest + decoder.decode(bytes, { stream: true })).split('\n')
    rest = lines.pop() ?? ''
    for (const line of lines) {
      if (!line.startsWith('data: ') || line.startsWith('data: [DONE]')) continue
      yield Chunk.parse(JSON.parse(line.slice('data: '.length)))
    }
  }
}

interface AskInput {
  apiKey: string
  model: PricedModel
  messages: readonly ChatMessage[]
  tools: readonly object[]
  maxTokens: number
  temperature: number
  signal: AbortSignal
  fetchFn: typeof fetch
  /** Called for each tool as soon as it is written out, while the next one is still coming. */
  onCall: (call: ToolCall) => void
}

export class BrokenReplyError extends Error {
  override name = 'BrokenReplyError'
  constructor(
    message: string,
    /** What the unfinished reply has cost, at a guess. */
    readonly usd: number,
  ) {
    super(message)
  }
}

export async function askModel(input: AskInput): Promise<ModelReply> {
  const { model, signal, onCall } = input
  const body = JSON.stringify({
    model: model.id,
    messages: input.messages,
    tools: input.tools,
    max_tokens: input.maxTokens,
    temperature: input.temperature,
    provider: { data_collection: 'deny' },
    usage: { include: true },
    stream: true,
  })
  const response = await input.fetchFn(`${API}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${input.apiKey}`, 'Content-Type': 'application/json' },
    body,
    signal,
  })
  if (!response.ok || !response.body) throw new Error(`model replied ${response.status}`)

  const reply: ModelReply = { text: '', calls: [], usd: 0, tokens: { input: 0, output: 0 } }
  let usage: Chunk['usage']
  let written = 0
  const guess = () =>
    (body.length / LETTERS_PER_TOKEN) * model.input + (written / LETTERS_PER_TOKEN) * model.output
  try {
    for await (const chunk of readChunks(response.body)) {
      if (chunk.error) throw new Error(chunk.error.message)
      usage = chunk.usage ?? usage
      const delta = chunk.choices[0]?.delta
      reply.text += delta?.content ?? ''
      written += delta?.content?.length ?? 0
      for (const part of delta?.tool_calls ?? []) {
        const known = reply.calls[part.index]
        const call = known ?? { id: part.id ?? `call-${part.index}`, name: '', input: '' }
        const previous = reply.calls[part.index - 1]
        if (!known) {
          if (previous) onCall(previous)
          reply.calls[part.index] = call
        }
        call.name += part.function?.name ?? ''
        call.input += part.function?.arguments ?? ''
        written += part.function?.arguments?.length ?? 0
      }
    }
  } catch (error) {
    throw new BrokenReplyError(error instanceof Error ? error.message : 'unknown', guess())
  }
  const last = reply.calls.at(-1)
  if (last) onCall(last)
  return {
    ...reply,
    usd: usage?.cost ?? guess(),
    tokens: { input: usage?.prompt_tokens ?? 0, output: usage?.completion_tokens ?? 0 },
  }
}
