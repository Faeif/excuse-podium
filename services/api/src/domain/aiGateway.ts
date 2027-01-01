import { randomUUID } from 'node:crypto'
import type { ChatModelTier } from '@ep/contracts'
import type { SharedAiHealthStore } from './redisGuard.ts'

export const OPENROUTER_CHAT_URL = 'https://openrouter.ai/api/v1/chat/completions'

let defaultHealthStore: SharedAiHealthStore | undefined

/** Wires the shared multi-instance Redis AI health store into every gateway call at process boot. */
export function setDefaultAiHealthStore(store: SharedAiHealthStore | undefined): void {
  defaultHealthStore = store
}

/**
 * FinOps Token Budgets per Chat Model Tier (derived from `usdPerCoin = $0.002222` to preserve >=60% gross margin
 * once deterministic Prompt Caching achieves >=75% cache hit rate).
 */
export interface TierTokenBudget {
  readonly maxInputTokens: number
  readonly maxOutputTokens: number
  readonly historyBudgetTokens: number
  readonly revenueUsd: number
}

export const TIER_TOKEN_BUDGETS: Record<ChatModelTier, TierTokenBudget> = {
  economy: {
    maxInputTokens: 3_000,
    maxOutputTokens: 900,
    historyBudgetTokens: 1_400,
    revenueUsd: 0.0044,
  },
  balanced: {
    maxInputTokens: 6_000,
    maxOutputTokens: 1_500,
    historyBudgetTokens: 3_000,
    revenueUsd: 0.0111,
  },
  deep: {
    maxInputTokens: 10_000,
    maxOutputTokens: 2_000,
    historyBudgetTokens: 5_000,
    revenueUsd: 0.0222,
  },
  master: {
    maxInputTokens: 10_000,
    maxOutputTokens: 2_000,
    historyBudgetTokens: 5_000,
    revenueUsd: 0.0222,
  },
}

const THAI_CHAR_RE = /[\u0E00-\u0E7F]/g

/**
 * Fast, zero-dependency Thai-aware token estimator.
 * Thai clusters average ~0.55 tokens/char on modern BPE tokenizers; Latin/JSON averages ~0.28 tokens/char.
 */
export function estimateTokens(text: string): number {
  if (!text) return 0
  const thaiMatches = text.match(THAI_CHAR_RE)
  const thaiCount = thaiMatches ? thaiMatches.length : 0
  const otherCount = Math.max(0, text.length - thaiCount)
  return Math.ceil(thaiCount * 0.55 + otherCount * 0.28)
}

export interface AiTelemetryRecord {
  readonly traceId: string
  readonly feature: string
  readonly modelRequested: string
  readonly modelServed: string
  readonly ttftMs: number
  readonly totalMs: number
  readonly inputTokens: number
  readonly cachedTokens: number
  readonly cacheHitRate: number
  readonly outputTokens: number
  readonly finishReason: string
  readonly ok: boolean
}

export interface AiGatewayLogger {
  info?: (obj: Record<string, unknown>, msg: string) => void
  warn?: (obj: Record<string, unknown>, msg: string) => void
}

export type OpenRouterContentPart =
  | { type: 'text'; text: string; cache_control?: { type: 'ephemeral' } }
  | { type: 'image_url'; image_url: { url: string } }

export interface OpenRouterMessage {
  role: 'system' | 'user' | 'assistant'
  content: string | OpenRouterContentPart[]
}

export interface OpenRouterChatRequest {
  feature: string
  title?: string
  /** Ordered preference list: OpenRouter routes natively across `models` without client-side sequential 24s waits. */
  models: readonly string[]
  messages: readonly OpenRouterMessage[]
  maxTokens: number
  temperature?: number
  responseFormat?: { type: 'json_object' } | Record<string, unknown>
  timeoutMs?: number
  traceId?: string
}

export interface OpenRouterChatResponse {
  text: string
  modelServed: string
  finishReason: string
  telemetry: AiTelemetryRecord
}

/**
 * Unified AI Gateway for OpenRouter calls across Excuse Podium.
 * - Uses OpenRouter native `models` fallback routing (eliminates serial per-model timeout stalls).
 * - Emits structured LLMOps telemetry (tokens, cached tokens, cache hit rate, latency, finish reason).
 * - Enforces `provider.data_collection: 'deny'` on every request.
 */
export async function callOpenRouterChat(
  req: OpenRouterChatRequest,
  deps: {
    apiKey?: string | undefined
    fetchFn?: typeof fetch | undefined
    logger?: AiGatewayLogger | undefined
  },
): Promise<OpenRouterChatResponse | null> {
  const apiKey = deps.apiKey?.trim()
  if (!apiKey || req.models.length === 0) return null
  const doFetch = deps.fetchFn ?? fetch
  const traceId = req.traceId ?? randomUUID()
  const rankedModels = defaultHealthStore
    ? await defaultHealthStore.rankModels(req.models)
    : [...req.models]
  const started = Date.now()

  // OpenRouter enforces max 3 items in `models[]`. Sending >3 triggers HTTP 400!
  const routedModels = rankedModels.slice(0, 3)
  const primary = routedModels[0] ?? ''

  const sendAttempt = async (opts: {
    model: string
    models?: string[] | undefined
    includeResponseFormat: boolean
  }) => {
    const body: Record<string, unknown> = {
      model: opts.model,
      ...(opts.models && opts.models.length > 1 ? { models: opts.models } : {}),
      temperature: req.temperature ?? 0.75,
      max_tokens: req.maxTokens,
      provider: { data_collection: 'deny' },
      messages: req.messages,
    }
    if (opts.includeResponseFormat && req.responseFormat) {
      body.response_format = req.responseFormat
    }
    const res = await doFetch(OPENROUTER_CHAT_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://excuse-podium.app',
        'X-Title': req.title ?? 'Excuse Podium AI Gateway',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(req.timeoutMs ?? 35_000),
    }).catch(() => null)
    return res
  }

  let res = await sendAttempt({
    model: primary,
    models: routedModels,
    includeResponseFormat: Boolean(req.responseFormat),
  })

  // Self-healing fallback: if routed call fails (e.g., 400 from response_format or provider quirk),
  // retry cleanly with single models in ranked order (dropping response_format if 400/422).
  if (!res?.ok) {
    const errStatus = res?.status ?? 0
    const errSnippet = res ? (await res.text().catch(() => '')).slice(0, 200) : 'network_or_timeout'
    deps.logger?.warn?.(
      {
        traceId,
        feature: req.feature,
        modelRequested: primary,
        status: errStatus,
        errSnippet,
        totalMs: Date.now() - started,
      },
      'ai_gateway_upstream_error',
    )
    if (
      defaultHealthStore &&
      primary &&
      (errStatus >= 500 || errStatus === 429 || errStatus === 0)
    ) {
      void defaultHealthStore.recordFailure(primary)
    }

    const dropFormat = errStatus === 400 || errStatus === 422
    for (const fallbackModel of rankedModels) {
      const retry = await sendAttempt({
        model: fallbackModel,
        includeResponseFormat: !dropFormat && Boolean(req.responseFormat),
      })
      if (retry?.ok) {
        res = retry
        break
      }
      const rStatus = retry?.status ?? 0
      if (defaultHealthStore && (rStatus >= 500 || rStatus === 429 || rStatus === 0)) {
        void defaultHealthStore.recordFailure(fallbackModel)
      }
    }
  }

  const totalMs = Date.now() - started
  if (!res?.ok) {
    deps.logger?.warn?.(
      {
        traceId,
        feature: req.feature,
        modelRequested: primary,
        status: res?.status ?? 0,
        totalMs,
      },
      'ai_gateway_all_attempts_failed',
    )
    return null
  }

  const payload = (await res.json().catch(() => null)) as {
    model?: string
    choices?: Array<{ message?: { content?: string }; finish_reason?: string }>
    usage?: {
      prompt_tokens?: number
      completion_tokens?: number
      prompt_tokens_details?: { cached_tokens?: number }
    }
  } | null

  const text = payload?.choices?.[0]?.message?.content?.trim() ?? ''
  const modelServed = payload?.model ?? primary
  const finishReason = payload?.choices?.[0]?.finish_reason ?? 'unknown'
  const inputTokens = payload?.usage?.prompt_tokens ?? 0
  const cachedTokens = payload?.usage?.prompt_tokens_details?.cached_tokens ?? 0
  const outputTokens = payload?.usage?.completion_tokens ?? 0
  const cacheHitRate = inputTokens > 0 ? Math.round((cachedTokens / inputTokens) * 1000) / 1000 : 0

  const telemetry: AiTelemetryRecord = {
    traceId,
    feature: req.feature,
    modelRequested: primary,
    modelServed,
    ttftMs: totalMs,
    totalMs,
    inputTokens,
    cachedTokens,
    cacheHitRate,
    outputTokens,
    finishReason,
    ok: text.length > 0,
  }
  deps.logger?.info?.({ ...telemetry }, 'ai_gateway_call')

  if (!text) return null
  if (defaultHealthStore && modelServed) {
    void defaultHealthStore.recordSuccess(modelServed)
  }
  return { text, modelServed, finishReason, telemetry }
}

const META_MARKER = '<<<META:'

/**
 * Streaming State-Machine Stripper for `<<<META:{...}>>>` trailers.
 * Buffers only the minimum tail needed to detect `<<<META:` across arbitrary chunk boundaries,
 * guaranteeing zero metadata flicker in SSE streams while capturing the complete trailer on `flush()`.
 */
export function createMetaStreamFilter() {
  let pending = ''
  let inMeta = false
  let metaBuffer = ''

  function longestPartialMarkerSuffix(str: string): number {
    const maxLen = Math.min(str.length, META_MARKER.length - 1)
    for (let len = maxLen; len > 0; len--) {
      if (str.endsWith(META_MARKER.slice(0, len))) return len
    }
    return 0
  }

  return {
    /** Feed a streaming delta; returns only verified user-visible prose safe to emit immediately. */
    push(chunk: string): string {
      if (!chunk) return ''
      if (inMeta) {
        metaBuffer += chunk
        return ''
      }
      pending += chunk
      const markerIdx = pending.indexOf(META_MARKER)
      if (markerIdx >= 0) {
        const visible = pending.slice(0, markerIdx)
        metaBuffer = pending.slice(markerIdx)
        pending = ''
        inMeta = true
        return visible
      }
      const keep = longestPartialMarkerSuffix(pending)
      const safeLen = pending.length - keep
      if (safeLen <= 0) return ''
      const visible = pending.slice(0, safeLen)
      pending = pending.slice(safeLen)
      return visible
    },
    /** Call at stream end to flush any remaining non-meta text and return the raw trailer block. */
    flush(): { tailText: string; rawMeta: string } {
      const tailText = pending
      pending = ''
      return { tailText, rawMeta: metaBuffer }
    },
  }
}
