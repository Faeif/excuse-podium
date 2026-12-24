import { CreatedStory, type SavedStory } from '@ep/contracts'
import type { Edit } from '@ep/contracts/story-edit'
import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { addMyStory, fetchNewerStory, saveMyStory } from '../create/madeStories.ts'
import { SaveRejected } from '../create/savedEpisodes.ts'

const SAVE_AFTER_MS = 1200
const HISTORY_STEPS = 100
/** How often to look whether somebody's AI app changed the story while it is open here. */
const LOOK_AGAIN_MS = 4_000
const CHANGED_ELSEWHERE = 412
const LOCAL_KEY = 'ep.studio.v1'

export function readLocalDraft(): CreatedStory | null {
  try {
    const draft = CreatedStory.safeParse(JSON.parse(localStorage.getItem(LOCAL_KEY) ?? 'null'))
    return draft.success ? draft.data : null
  } catch {
    return null
  }
}

export function writeLocalDraft(story: CreatedStory | null): boolean {
  try {
    if (story) localStorage.setItem(LOCAL_KEY, JSON.stringify(story))
    else localStorage.removeItem(LOCAL_KEY)
    return true
  } catch {
    return false
  }
}

interface History {
  story: CreatedStory
  past: readonly CreatedStory[]
  future: readonly CreatedStory[]
  field: string | undefined
}
type Step = { kind: 'edit'; edit: Edit; field?: string | undefined } | { kind: 'undo' | 'redo' }

/** Typing in one field counts as one step, so undo takes back the thought and not a letter. */
export function stepHistory(history: History, step: Step): History {
  const { story, past, future, field } = history
  if (step.kind === 'edit') {
    const next = step.edit(story)
    if (next === story) return history
    const goesOn = step.field !== undefined && step.field === field
    return {
      story: next,
      past: goesOn ? past : [...past, story].slice(-HISTORY_STEPS),
      future: [],
      field: step.field,
    }
  }
  const [from, to] = step.kind === 'undo' ? [past, future] : [future, past]
  const target = from.at(-1)
  if (!target) return history
  const [left, kept] = [from.slice(0, -1), [...to, story]]
  return {
    story: target,
    past: step.kind === 'undo' ? left : kept,
    future: step.kind === 'undo' ? kept : left,
    field: undefined,
  }
}

export type SaveStatus =
  | 'new'
  | 'on-device'
  | 'not-on-device'
  | 'waiting'
  | 'saving'
  | 'saved'
  | 'elsewhere'
  | 'failed'
  | 'full'
  | 'refused'

const PROBLEM_BY_STATUS: Record<number, SaveStatus> = { 409: 'full', 422: 'refused' }
const problemOf = (error: unknown): SaveStatus =>
  (error instanceof SaveRejected && PROBLEM_BY_STATUS[error.status]) || 'failed'

export interface Opening {
  story: CreatedStory
  saved: SavedStory | null
  /** Nothing worth keeping yet, so it is not saved until the first change. */
  isBlank?: boolean
}

interface StudioOptions {
  signedIn: boolean
  /** An AI app may be changing the same story from outside. */
  isShared: boolean
  onAdded: (id: string) => void
}

/** The story being written: every change can be undone, and all of them save themselves. */
export function useStudio(opening: Opening, { signedIn, isShared, onAdded }: StudioOptions) {
  const [history, step] = useReducer(stepHistory, {
    story: opening.story,
    past: [],
    future: [],
    field: undefined,
  })
  const { story } = history
  const [saved, setSaved] = useState(opening.saved)
  const [status, setStatus] = useState<SaveStatus>(opening.saved ? 'saved' : 'new')
  const [requestKey] = useState(() => crypto.randomUUID())
  const server = useRef({
    saved: opening.saved,
    story: opening.saved || opening.isBlank ? opening.story : null,
  })
  const running = useRef<Promise<unknown> | null>(null)
  const latest = useRef({ story, onAdded, mounted: true })
  latest.current = { ...latest.current, story, onAdded }

  /** Takes over what was changed elsewhere. What was here before is one undo away. */
  const takeOver = useCallback(async () => {
    const { saved } = server.current
    const newer = saved && (await fetchNewerStory(saved.id).catch(() => null))
    if (!newer) return
    server.current = { saved: newer, story: newer.draft }
    setSaved(newer)
    step({ kind: 'edit', edit: () => newer.draft })
    setStatus('elsewhere')
  }, [])

  const persist = useCallback(async (): Promise<SavedStory | null> => {
    while (running.current) await running.current
    const { story } = latest.current
    const { saved } = server.current
    if (saved && server.current.story === story) return saved
    setStatus('saving')
    const request = saved ? saveMyStory(saved.id, story) : addMyStory(story, requestKey)
    running.current = request.catch(() => null)
    try {
      const result = await request
      server.current = { saved: result, story }
      setSaved(result)
      setStatus(latest.current.story === story ? 'saved' : 'waiting')
      if (!saved) writeLocalDraft(null)
      if (!saved && latest.current.mounted) latest.current.onAdded(result.id)
      return result
    } catch (error) {
      if (error instanceof SaveRejected && error.status === CHANGED_ELSEWHERE) await takeOver()
      else setStatus(problemOf(error))
      return null
    } finally {
      running.current = null
    }
  }, [requestKey, takeOver])

  useEffect(() => {
    if (!isShared || !signedIn) return
    const look = setInterval(() => {
      const isBusy = running.current || latest.current.story !== server.current.story
      if (!isBusy && document.visibilityState === 'visible') void takeOver()
    }, LOOK_AGAIN_MS)
    return () => clearInterval(look)
  }, [isShared, signedIn, takeOver])

  useEffect(() => {
    if (story === server.current.story) return
    if (!signedIn) return setStatus(writeLocalDraft(story) ? 'on-device' : 'not-on-device')
    setStatus('waiting')
    const timer = setTimeout(() => void persist(), SAVE_AFTER_MS)
    return () => clearTimeout(timer)
  }, [story, signedIn, persist])

  useEffect(() => {
    latest.current.mounted = true
    return () => {
      latest.current.mounted = false
      if (signedIn && latest.current.story !== server.current.story) void persist()
    }
  }, [signedIn, persist])

  const isAtRisk = ['waiting', 'saving', 'failed', 'full', 'refused', 'not-on-device'].includes(
    status,
  )
  useEffect(() => {
    if (!isAtRisk) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [isAtRisk])

  const edit = useCallback(
    (change: Edit, field?: string) => step({ kind: 'edit', edit: change, field }),
    [],
  )
  return {
    story,
    edit,
    undo: history.past.length > 0 ? () => step({ kind: 'undo' }) : null,
    redo: history.future.length > 0 ? () => step({ kind: 'redo' }) : null,
    saved,
    setSaved: (next: SavedStory) => {
      server.current = { ...server.current, saved: next }
      setSaved(next)
    },
    status,
    persist,
  }
}
