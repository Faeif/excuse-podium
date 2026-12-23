import { z } from 'zod'

export interface SonioxToken {
  text: string
  startMs: number
  endMs: number
  isFinal: boolean
  language?: string
  speaker?: string
  confidence?: number
  translationStatus?: 'none' | 'original' | 'translation'
}

export interface SonioxTranscriptSnapshot {
  finalText: string
  partialText: string
  fullText: string
  translatedText: string
  detectedLanguages: string[]
  detectedSpeakers: string[]
  tokens: SonioxToken[]
}

export interface SonioxSttSessionConfig {
  tempApiKey: string
  websocketUrl: string
  model: 'stt-rt-v6'
  languageHints?: string[]
  contextTerms?: string[]
  context?: { terms: string[] }
  enableLanguageIdentification?: boolean
  enableEndpointDetection?: boolean
  enableSpeakerDiarization?: boolean
  enableAgentTextInput?: boolean
  maxEndpointDelayMs?: number
  translation?: {
    type: 'one_way'
    targetLanguage: string
  }
}

const SttTokenResponse = z.object({
  tempApiKey: z.string().min(1),
  sttConfig: z.looseObject({
    websocketUrl: z.url({ protocol: /^wss$/ }),
    model: z.literal('stt-rt-v6'),
  }),
})

export function readSttToken(json: unknown): SonioxSttSessionConfig {
  const { tempApiKey, sttConfig } = SttTokenResponse.parse(json)
  return { ...sttConfig, tempApiKey }
}

type RawSonioxMessage = {
  tokens?: Array<{
    text?: string
    start_ms?: number
    end_ms?: number
    is_final?: boolean
    language?: string
    speaker?: string
    confidence?: number
    translation_status?: 'none' | 'original' | 'translation'
  }>
  error_message?: string
  finished?: boolean
}

export class SonioxTranscriptAccumulator {
  private readonly finalTokens: SonioxToken[] = []
  private partialTokens: SonioxToken[] = []
  private readonly finalTranslationTokens: SonioxToken[] = []
  private partialTranslationTokens: SonioxToken[] = []

  ingest(raw: RawSonioxMessage): SonioxTranscriptSnapshot {
    const incoming = raw.tokens ?? []
    const nextPartials: SonioxToken[] = []
    const nextPartialTranslations: SonioxToken[] = []

    for (const t of incoming) {
      if (typeof t.text !== 'string' || t.text === '<end>') continue
      const token: SonioxToken = {
        text: t.text,
        startMs: typeof t.start_ms === 'number' ? t.start_ms : 0,
        endMs: typeof t.end_ms === 'number' ? t.end_ms : 0,
        isFinal: Boolean(t.is_final),
        ...(t.language ? { language: t.language } : {}),
        ...(t.speaker ? { speaker: t.speaker } : {}),
        ...(typeof t.confidence === 'number' ? { confidence: t.confidence } : {}),
        ...(t.translation_status ? { translationStatus: t.translation_status } : {}),
      }
      if (token.translationStatus === 'translation') {
        if (token.isFinal) {
          this.finalTranslationTokens.push(token)
        } else {
          nextPartialTranslations.push(token)
        }
        continue
      }
      if (token.isFinal) {
        this.finalTokens.push(token)
      } else {
        nextPartials.push(token)
      }
    }

    this.partialTokens = nextPartials
    this.partialTranslationTokens = nextPartialTranslations
    return this.snapshot()
  }

  snapshot(): SonioxTranscriptSnapshot {
    const finalText = this.finalTokens.map((t) => t.text).join('')
    const partialText = this.partialTokens.map((t) => t.text).join('')
    const translatedFinal = this.finalTranslationTokens.map((t) => t.text).join('')
    const translatedPartial = this.partialTranslationTokens.map((t) => t.text).join('')
    const languages = new Set<string>()
    const speakers = new Set<string>()
    for (const t of [...this.finalTokens, ...this.partialTokens]) {
      if (t.language) languages.add(t.language)
      if (t.speaker) speakers.add(t.speaker)
    }
    return {
      finalText: finalText.trim(),
      partialText: partialText.trim(),
      fullText: `${finalText}${partialText}`.trim(),
      translatedText: `${translatedFinal}${translatedPartial}`.trim(),
      detectedLanguages: [...languages],
      detectedSpeakers: [...speakers],
      tokens: [...this.finalTokens, ...this.partialTokens],
    }
  }
}

export function buildSonioxHandshakePayload(config: SonioxSttSessionConfig): string {
  const terms = config.context?.terms ?? config.contextTerms ?? []
  return JSON.stringify({
    api_key: config.tempApiKey,
    model: config.model,
    audio_format: 'auto',
    enable_language_identification: config.enableLanguageIdentification ?? true,
    enable_endpoint_detection: config.enableEndpointDetection ?? true,
    enable_speaker_diarization: config.enableSpeakerDiarization ?? false,
    ...(config.enableAgentTextInput ? { enable_agent_text_input: true } : {}),
    ...(typeof config.maxEndpointDelayMs === 'number'
      ? { max_endpoint_delay_ms: config.maxEndpointDelayMs }
      : {}),
    ...(config.translation
      ? {
          translation: {
            type: config.translation.type,
            target_language: config.translation.targetLanguage,
          },
        }
      : {}),
    ...(config.languageHints && config.languageHints.length > 0
      ? { language_hints: config.languageHints }
      : {}),
    ...(terms.length > 0 ? { context: { terms } } : {}),
  })
}

export class SonioxRealtimeClient {
  private ws: WebSocket | null = null
  private readonly accumulator = new SonioxTranscriptAccumulator()
  private finishResolver: (() => void) | null = null

  constructor(
    private readonly config: SonioxSttSessionConfig,
    private readonly callbacks: {
      onUpdate: (snapshot: SonioxTranscriptSnapshot) => void
      onError?: (message: string) => void
      onClose?: () => void
    },
  ) {}

  connect(timeoutMs = 2500): Promise<void> {
    return new Promise((resolve, reject) => {
      let settled = false
      const ws = new WebSocket(this.config.websocketUrl)
      this.ws = ws

      const timer = setTimeout(() => {
        if (!settled) {
          settled = true
          ws.close()
          reject(new Error('Soniox WebSocket connect timeout'))
        }
      }, timeoutMs)

      ws.onopen = () => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        ws.send(buildSonioxHandshakePayload(this.config))
        resolve()
      }
      ws.onmessage = (event) => {
        if (typeof event.data !== 'string') return
        try {
          const parsed = JSON.parse(event.data) as RawSonioxMessage
          if (parsed.error_message) {
            this.callbacks.onError?.(parsed.error_message)
            return
          }
          this.callbacks.onUpdate(this.accumulator.ingest(parsed))
          if (parsed.finished && this.finishResolver) {
            const done = this.finishResolver
            this.finishResolver = null
            done()
          }
        } catch {
          this.callbacks.onError?.('Malformed Soniox payload')
        }
      }
      ws.onerror = () => {
        clearTimeout(timer)
        this.callbacks.onError?.('Soniox WebSocket connection failed')
        if (!settled) {
          settled = true
          reject(new Error('Soniox WebSocket connection failed'))
        }
      }
      ws.onclose = () => {
        clearTimeout(timer)
        this.ws = null
        if (!settled) {
          settled = true
          reject(new Error('Soniox WebSocket closed before open'))
        }
        if (this.finishResolver) {
          const done = this.finishResolver
          this.finishResolver = null
          done()
        }
        this.callbacks.onClose?.()
      }
    })
  }

  sendAudioChunk(chunk: ArrayBuffer | Blob): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(chunk)
    }
  }

  /** Stream agent spoken text to Soniox stt-rt-v6 for Agent Voice Echo Cancellation. */
  sendAgentText(text: string): void {
    const trimmed = text.trim()
    if (trimmed && this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'agent_text', text: trimmed }))
    }
  }

  async finishAndFlush(waitMs = 1200): Promise<SonioxTranscriptSnapshot> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send('')
      await new Promise<void>((resolve) => {
        const timer = setTimeout(() => {
          this.finishResolver = null
          resolve()
        }, waitMs)
        this.finishResolver = () => {
          clearTimeout(timer)
          resolve()
        }
      })
    }
    return this.accumulator.snapshot()
  }

  close(): void {
    if (this.ws) {
      this.ws.onopen = null
      this.ws.onmessage = null
      this.ws.onerror = null
      this.ws.onclose = null
      this.ws.close()
      this.ws = null
    }
  }
}
