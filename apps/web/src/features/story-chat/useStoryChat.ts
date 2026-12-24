import { hasAsset } from '@ep/assets'
import type { CreatedStory, RecipeId } from '@ep/contracts'
import type { Edit } from '@ep/contracts/story-edit'
import { runStoryTool, type StoryChange, type StoryTarget } from '@ep/contracts/story-tools'
import { useEffect, useRef, useState } from 'react'
import { getPreferences } from '../settings/preferencesStore.ts'
import { askStoryAi, ChatRefused } from './chatApi.ts'
import {
  type AiEntry,
  type ChatEntry,
  forAi,
  keepChat,
  readChat,
  type StopReason,
} from './chatLog.ts'

const REASONS: Record<number, StopReason> = { 409: 'busy', 429: 'too-often' }
const reasonFor = (error: unknown): StopReason =>
  (error instanceof ChatRefused && REASONS[error.status]) || 'failed'

export interface Order {
  text: string
  recipe?: RecipeId | undefined
  only?: StoryTarget | undefined
}

interface Studio {
  storyId: string
  story: CreatedStory
  edit: (change: Edit, field?: string) => void
  /** Lets the stage follow what is being written. */
  onChange: (change: StoryChange) => void
}

/** The talk with the AI about the open story. Each answer is one step for undo. */
export function useStoryChat({ storyId, story, edit, onChange }: Studio) {
  const [log, setLog] = useState<readonly ChatEntry[]>(() => readChat(storyId))
  const [working, setWorking] = useState<AbortController | null>(null)
  const latest = useRef({ story, log, onChange, working })
  latest.current = { story, log, onChange, working }

  useEffect(() => {
    if (!working) keepChat(storyId, log)
  }, [storyId, log, working])
  useEffect(() => () => latest.current.working?.abort(), [])

  const patch = (id: string, change: (entry: AiEntry) => AiEntry) =>
    setLog((entries) =>
      entries.map((entry) => (entry.id === id && entry.from === 'ai' ? change(entry) : entry)),
    )

  async function send({ text, recipe, only }: Order) {
    if (latest.current.working) return
    const id = crypto.randomUUID()
    const control = new AbortController()
    const before = latest.current.story
    const earlier = forAi(latest.current.log)
    const { chatModel, chatBudget } = getPreferences()
    setWorking(control)
    setLog((entries) => [
      ...entries,
      { id: `${id}-asked`, from: 'creator', text },
      { id, from: 'ai', text: '', changes: [], before },
    ])
    let now = before
    const end = (why: StopReason, coins = 0, model = '') =>
      patch(id, (entry) => ({ ...entry, after: now, end: { why, coins, model } }))
    try {
      const request = {
        story: before,
        text,
        earlier,
        recipe,
        only: only?.part === 'story' ? undefined : (only as never),
        model: chatModel,
        budget: chatBudget,
      }
      for await (const event of askStoryAi(request, control.signal)) {
        if (event.kind === 'text') patch(id, (entry) => ({ ...entry, text: event.text }))
        if (event.kind === 'end') return end(event.why, event.coins, event.model)
        if (event.kind !== 'tool') continue
        const result = runStoryTool(now, event.name, event.input, { hasPicture: hasAsset })
        if (!result.ok) continue
        now = result.story
        edit(() => result.story, `chat-${id}`)
        patch(id, (entry) => ({ ...entry, changes: [...entry.changes, result.change] }))
        latest.current.onChange(result.change)
      }
      end('failed')
    } catch (error) {
      end(control.signal.aborted ? 'stopped' : reasonFor(error))
    } finally {
      setWorking(null)
    }
  }

  return { log, isWorking: working !== null, send, stop: () => working?.abort() }
}
export type StoryChat = ReturnType<typeof useStoryChat>
