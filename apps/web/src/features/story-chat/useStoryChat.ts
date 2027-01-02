import { hasAsset, thingDefaults } from '@ep/assets'
import { type CreatedStory, jobOf, readClipName } from '@ep/contracts'
import type { Edit } from '@ep/contracts/story-edit'
import { runStoryTool, type StoryChange } from '@ep/contracts/story-tools'
import { useEffect, useRef, useState } from 'react'
import { getPreferences } from '../settings/preferencesStore.ts'
import { askStoryAi, ChatRefused } from './chatApi.ts'
import {
  type AiEntry,
  addStep,
  type ChatEntry,
  endThought,
  forAi,
  keepChat,
  type Order,
  readChat,
  type StopReason,
} from './chatLog.ts'

const hasPicture = (id: string) => hasAsset(id) || readClipName(id) !== null
const REASONS: Record<number, StopReason> = { 409: 'busy', 429: 'too-often' }
const reasonFor = (error: unknown): StopReason =>
  (error instanceof ChatRefused && REASONS[error.status]) || 'failed'

interface Studio {
  storyId: string
  story: CreatedStory
  edit: (change: Edit, field?: string) => void
  /** Lets the stage follow what is being written. */
  onChange: (change: StoryChange) => void
  /** The library has a new picture. */
  onDrawn: () => void
}

/** The talk with the AI about the open story. Each answer is one step for undo. */
export function useStoryChat({ storyId, story, edit, onChange, onDrawn }: Studio) {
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

  async function run(wanted: Order, before: CreatedStory, talk: readonly ChatEntry[]) {
    if (latest.current.working) return
    const id = crypto.randomUUID()
    const control = new AbortController()
    const since = Date.now()
    const { chatModel, chatBudget, chatEffort, chatMode } = getPreferences()
    const order = { mode: chatMode, skills: [], ...wanted }
    setWorking(control)
    setLog([
      ...talk,
      { id: `${id}-asked`, from: 'creator', text: order.text },
      { id, from: 'ai', since, steps: [], order, before },
    ])
    let now = before
    const end = (why: StopReason, coins = 0, model = '') =>
      patch(id, ({ doing, ...entry }) => {
        const closed = endThought(entry.steps, Date.now())
        const hasChanged = closed.some((step) => step.kind === 'change')
        const steps =
          why === 'done' && hasChanged
            ? closed.map((step) =>
                step.kind === 'plan'
                  ? {
                      ...step,
                      plan: {
                        ...step.plan,
                        steps: step.plan.steps.map((item) => ({ ...item, state: 'done' as const })),
                      },
                    }
                  : step,
              )
            : closed
        return {
          ...entry,
          steps,
          after: now,
          end: { why, coins, model, ms: Date.now() - since },
        }
      })
    try {
      const request = {
        ...order,
        story: before,
        earlier: forAi(talk),
        model: chatModel,
        budget: chatBudget,
        effort: chatEffort,
      }
      for await (const event of askStoryAi(request, control.signal)) {
        if (event.kind === 'end') return end(event.why, event.coins, event.model)
        if (event.kind === 'text' || event.kind === 'thought')
          patch(id, (entry) => addStep(entry, event, Date.now()))
        if (event.kind === 'doing')
          patch(id, (entry) => ({
            ...entry,
            steps: endThought(entry.steps, Date.now()),
            doing: event.tool,
          }))
        if (event.kind === 'text' || event.kind === 'thought' || event.kind === 'doing') continue
        if (event.kind !== 'tool') {
          patch(id, (entry) => addStep(entry, event, Date.now()))
          if (event.kind === 'picture') onDrawn()
          continue
        }
        const result = runStoryTool(now, event.name, event.input, {
          hasPicture,
          jobOf: (asset) => jobOf(thingDefaults(asset)),
        })
        if (!result.ok) continue
        now = result.story
        edit(() => result.story, `chat-${id}`)
        patch(id, (entry) => addStep(entry, { kind: 'change', change: result.change }, Date.now()))
        latest.current.onChange(result.change)
      }
      end('failed')
    } catch (error) {
      end(control.signal.aborted ? 'stopped' : reasonFor(error))
    } finally {
      // A clip that was filmed on the way is in the library too.
      onDrawn()
      setWorking(null)
    }
  }

  const send = (order: Order) => run(order, latest.current.story, latest.current.log)
  /** The same request once more, as if the first answer had never been. */
  function retry({ id, order, before }: AiEntry) {
    if (!order || !before) return
    edit(() => before)
    void run(
      order,
      before,
      latest.current.log.filter((entry) => entry.id !== id && entry.id !== `${id}-asked`),
    )
  }

  return { log, isWorking: working !== null, send, retry, stop: () => working?.abort() }
}
export type StoryChat = ReturnType<typeof useStoryChat>
