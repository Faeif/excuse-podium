import { ChatModels, StoryChatEvent, type StoryChatRequest } from '@ep/contracts'
import { useEffect, useState } from 'react'

const MODELS_TIMEOUT_MS = 12_000
/** The server gives up first, and says so. */
const ANSWER_TIMEOUT_MS = 660_000

export class ChatRefused extends Error {
  constructor(readonly status: number) {
    super(`chat replied ${status}`)
  }
}

let asked: Promise<ChatModels> | undefined

async function fetchModels(): Promise<ChatModels> {
  const response = await fetch('/api/create/chat/models', {
    signal: AbortSignal.timeout(MODELS_TIMEOUT_MS),
  })
  if (!response.ok) throw new ChatRefused(response.status)
  return ChatModels.parse(await response.json())
}

/** What the chat can use. `off` when it is switched off or cannot be reached. */
export function useChatModels(): ChatModels | 'loading' | 'off' {
  const [models, setModels] = useState<ChatModels | 'loading' | 'off'>('loading')
  useEffect(() => {
    let current = true
    asked ??= fetchModels()
    asked.then(
      (loaded) => current && setModels(loaded),
      () => {
        asked = undefined
        if (current) setModels('off')
      },
    )
    return () => {
      current = false
    }
  }, [])
  return models
}

/** What the AI does, as it does it. */
export async function* askStoryAi(
  request: StoryChatRequest,
  stop: AbortSignal,
): AsyncGenerator<StoryChatEvent> {
  const response = await fetch('/api/create/chat', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
    signal: AbortSignal.any([stop, AbortSignal.timeout(ANSWER_TIMEOUT_MS)]),
  })
  if (!response.ok || !response.body) throw new ChatRefused(response.status)
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let rest = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return
    const lines = (rest + decoder.decode(value, { stream: true })).split('\n')
    rest = lines.pop() ?? ''
    for (const line of lines) if (line) yield StoryChatEvent.parse(JSON.parse(line))
  }
}
