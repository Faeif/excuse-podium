import type { ChatEffort } from '@ep/contracts'
import { z } from 'zod'

const API = 'https://openrouter.ai/api/v1'
const LIST_TIMEOUT_MS = 8_000
/** A provider that is only slow keeps sending signs of life; one that is stuck sends nothing. */
export const SILENCE_MS = 30_000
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
  canThink: boolean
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
    const canThink = supported_parameters?.includes('reasoning') ?? false
    return isUsable
      ? [{ id, name, input: pricing.prompt, output: pricing.completion, canThink }]
      : []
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
type TextPart = { type: 'text'; text: string; cache_control?: object }
export type ChatMessage =
  | { role: 'system'; content: TextPart[] }
  | { role: 'user'; content: string | TextPart[] }
  | {
      role: 'assistant'
      content: string | TextPart[]
      tool_calls?: object[]
      reasoning_details?: ThoughtPart[]
    }
  | { role: 'tool'; tool_call_id: string; content: string }

export interface ModelReply {
  text: string
  /** Has to go back as it came, or the model forgets why it called its tools. */
  thoughts: ThoughtPart[]
  calls: ToolCall[]
  usd: number
  tokens: { input: number; output: number }
}

const ThoughtPart = z.looseObject({
  type: z.string(),
  index: z.number().nullish(),
  text: z.string().nullish(),
  summary: z.string().nullish(),
})
type ThoughtPart = z.infer<typeof ThoughtPart>

/** Thoughts come in pieces too. Pieces of one thought share its type and index. */
function addThought(thoughts: ThoughtPart[], part: ThoughtPart): ThoughtPart[] {
  const last = thoughts.at(-1)
  const isSame = last?.type === part.type && last.index === part.index
  if (!last || !isSame || part.type === 'reasoning.encrypted') return [...thoughts, part]
  const known = Object.fromEntries(Object.entries(part).filter(([, value]) => value != null))
  const joined = {
    ...last,
    ...known,
    ...(part.text != null && { text: (last.text ?? '') + part.text }),
    ...(part.summary != null && { summary: (last.summary ?? '') + part.summary }),
  }
  return [...thoughts.slice(0, -1), joined]
}

const Chunk = z.object({
  error: z.object({ message: z.string() }).optional(),
  choices: z
    .array(
      z.object({
        delta: z
          .object({
            content: z.string().nullish(),
            reasoning: z.string().nullish(),
            reasoning_details: z.array(ThoughtPart).nullish(),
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

async function* readChunks(
  body: ReadableStream<Uint8Array>,
  onSign: () => void,
): AsyncGenerator<Chunk> {
  const decoder = new TextDecoder()
  let rest = ''
  for await (const bytes of body) {
    onSign()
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
  effort: ChatEffort
  messages: readonly ChatMessage[]
  tools: readonly object[]
  maxTokens: number
  temperature: number
  signal: AbortSignal
  fetchFn: typeof fetch
  /** Called for each tool as soon as it is written out, while the next one is still coming. */
  onCall: (call: ToolCall) => void
  onText: (piece: string) => void
  onThought: (piece: string) => void
  onCallStart: (tool: string) => void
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

/** Gives up on a provider that has gone silent. */
function watchSilence() {
  const silence = new AbortController()
  let timer: NodeJS.Timeout | undefined
  const stop = () => clearTimeout(timer)
  const onSign = () => {
    stop()
    timer = setTimeout(() => silence.abort(new Error('went silent')), SILENCE_MS)
  }
  onSign()
  return { signal: silence.signal, onSign, stop }
}

export async function askModel(input: AskInput): Promise<ModelReply> {
  const watch = watchSilence()
  const signal = AbortSignal.any([input.signal, watch.signal])
  try {
    return await readReply({ ...input, signal }, watch.onSign)
  } finally {
    watch.stop()
  }
}

async function readReply(input: AskInput, onSign: () => void): Promise<ModelReply> {
  const { model, signal, onCall } = input
  const body = JSON.stringify({
    model: model.id,
    messages: input.messages,
    tools: input.tools,
    max_tokens: input.maxTokens,
    temperature: input.temperature,
    provider: { data_collection: 'deny' },
    ...(model.canThink && { reasoning: { effort: input.effort } }),
    usage: { include: true },
    stream: true,
    // Moves on with every step, so each one only pays in full for what is new.
    ...(model.id.startsWith('anthropic/') && { cache_control: { type: 'ephemeral' } }),
  })
  const response = await input.fetchFn(`${API}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${input.apiKey}`, 'Content-Type': 'application/json' },
    body,
    signal,
  })
  if (!response.ok || !response.body) throw new Error(`model replied ${response.status}`)

  const reply: ModelReply = {
    text: '',
    thoughts: [],
    calls: [],
    usd: 0,
    tokens: { input: 0, output: 0 },
  }
  let usage: Chunk['usage']
  let written = 0
  const guess = () =>
    (body.length / LETTERS_PER_TOKEN) * model.input + (written / LETTERS_PER_TOKEN) * model.output
  try {
    for await (const chunk of readChunks(response.body, onSign)) {
      if (chunk.error) throw new Error(chunk.error.message)
      usage = chunk.usage ?? usage
      const delta = chunk.choices[0]?.delta
      if (delta?.reasoning) input.onThought(delta.reasoning)
      if (delta?.content) input.onText(delta.content)
      reply.text += delta?.content ?? ''
      reply.thoughts = (delta?.reasoning_details ?? []).reduce(addThought, reply.thoughts)
      written += (delta?.content?.length ?? 0) + (delta?.reasoning?.length ?? 0)
      for (const part of delta?.tool_calls ?? []) {
        const known = reply.calls[part.index]
        const call = known ?? { id: part.id ?? `call-${part.index}`, name: '', input: '' }
        const previous = reply.calls[part.index - 1]
        if (!known) {
          if (previous) onCall(previous)
          reply.calls[part.index] = call
        }
        call.name += part.function?.name ?? ''
        if (!known) input.onCallStart(call.name)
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
