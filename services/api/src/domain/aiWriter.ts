import type { AiPrompt } from '@ep/scenarios'
import { z } from 'zod'
import type { ApiEnv } from '../lib/env.ts'

/** `picture` is a WebP file and `film` an MP4, for a model that can see. */
export type AiMessages = {
  system: string
  user: string
  picture?: Uint8Array
  film?: Uint8Array
}

const base64 = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64')

export class UnsafeReplyError extends Error {
  override name = 'UnsafeReplyError'
}

const OpenRouterReply = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string() }) })).min(1),
})
const GeminiReply = z.object({
  candidates: z
    .array(
      z.object({ content: z.object({ parts: z.array(z.object({ text: z.string() })).min(1) }) }),
    )
    .min(1),
})

function openRouterWriter(env: ApiEnv, model: string, prompt: AiPrompt, http: typeof fetch) {
  return async ({ system, user, picture, film }: AiMessages): Promise<string> => {
    const seen = film
      ? { type: 'video_url', video_url: { url: `data:video/mp4;base64,${base64(film)}` } }
      : picture && {
          type: 'image_url',
          image_url: { url: `data:image/webp;base64,${base64(picture)}` },
        }
    const res = await http('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        max_tokens: prompt.maxOutputTokens,
        temperature: prompt.temperature,
        provider: { data_collection: 'deny' },
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: seen ? [{ type: 'text', text: user }, seen] : user },
        ],
      }),
      signal: AbortSignal.timeout(prompt.timeoutMs),
    })
    if (!res.ok) throw new Error(`writer replied ${res.status}`)
    return OpenRouterReply.parse(await res.json()).choices[0]?.message.content ?? ''
  }
}

function geminiWriter(env: ApiEnv, prompt: AiPrompt, http: typeof fetch) {
  return async ({ system, user, picture, film }: AiMessages): Promise<string> => {
    const seen = film
      ? { inlineData: { mimeType: 'video/mp4', data: base64(film) } }
      : picture && { inlineData: { mimeType: 'image/webp', data: base64(picture) } }
    const model = encodeURIComponent(env.GEMINI_MODEL)
    const res = await http(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY ?? '' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: user }, ...(seen ? [seen] : [])] }],
          generationConfig: {
            maxOutputTokens: prompt.maxOutputTokens,
            temperature: prompt.temperature,
            responseMimeType: 'application/json',
          },
        }),
        signal: AbortSignal.timeout(prompt.timeoutMs),
      },
    )
    if (!res.ok) throw new Error(`writer replied ${res.status}`)
    const [candidate] = GeminiReply.parse(await res.json()).candidates
    return candidate?.content.parts.map((part) => part.text).join('') ?? ''
  }
}

function availableWriters(env: ApiEnv, prompt: AiPrompt, http: typeof fetch) {
  const mode = env.LLM_MODE
  const models = [...new Set([env.OPENROUTER_MODEL, env.OPENROUTER_FALLBACK_MODEL])]
  return [
    ...((mode === 'openrouter' || mode === 'auto') && env.OPENROUTER_API_KEY
      ? models.map((model) => openRouterWriter(env, model, prompt, http))
      : []),
    ...((mode === 'gemini' || mode === 'auto') && env.GEMINI_API_KEY
      ? [geminiWriter(env, prompt, http)]
      : []),
  ]
}

/** The names of our own fields and the marks around a player's words are never for a player to read. */
const OUR_OWN_WORDS = /<\/?PLAYER_\w+>|\s*\bplayerName\b/g

/** Asks each configured AI in turn. Nothing when none is configured or none gave a usable reply. */
export async function askAi<T>(input: {
  env: ApiEnv
  prompt: AiPrompt
  messages: AiMessages
  read: (json: unknown) => T
  onFailure: (reason: string) => void
  fetchFn?: typeof fetch
}): Promise<T | null> {
  for (const write of availableWriters(input.env, input.prompt, input.fetchFn ?? fetch)) {
    try {
      const raw = (await write(input.messages)).replace(OUR_OWN_WORDS, '')
      return input.read(JSON.parse(raw.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, '')))
    } catch (error) {
      input.onFailure(error instanceof Error ? error.name : 'unknown')
    }
  }
  return null
}
