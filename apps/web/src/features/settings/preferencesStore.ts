import { ChatEffort, ChatMode } from '@ep/contracts'
import { useSyncExternalStore } from 'react'
import { z } from 'zod'

const STORAGE_KEY = 'ep.preferences.v1'

export const TEXT_SPEEDS = ['slow', 'normal', 'fast', 'instant'] as const
export type TextSpeed = (typeof TEXT_SPEEDS)[number]

export const EFFECT_LEVELS = ['full', 'light', 'off'] as const
export type EffectLevel = (typeof EFFECT_LEVELS)[number]

/** What is under the stage, and what is next to it. */
export const DOCK = { min: 140, usual: 240, max: 640 }
export const PANEL = { min: 320, usual: 400, max: 720 }

const UserPreferencesSchema = z.object({
  voiceVolume: z.number().min(0).max(1).default(1),
  sfxVolume: z.number().min(0).max(1).default(0.75),
  musicVolume: z.number().min(0).max(1).default(0.35),
  autoDuckOnVoice: z.boolean().default(true),
  reducedMotion: z.boolean().default(false),
  textSpeed: z.enum(TEXT_SPEEDS).default('normal'),
  autoPlay: z.boolean().default(true),
  effects: z.enum(EFFECT_LEVELS).default('full'),
  /** Nothing means whatever is recommended today. */
  chatModel: z.string().optional(),
  chatBudget: z.number().int().positive().optional(),
  chatEffort: ChatEffort.default('medium'),
  chatMode: ChatMode.default('auto'),
  /** How a creator divided the studio, in pixels. */
  studioDock: z.number().default(DOCK.usual),
  studioPanel: z.number().default(PANEL.usual),
  /** The library as shelves, or as a board that shows what came from what. */
  libraryLook: z.enum(['shelves', 'board']).default('shelves'),
})

export type UserPreferences = z.infer<typeof UserPreferencesSchema>

export const DEFAULT_PREFERENCES: UserPreferences = {
  voiceVolume: 1,
  sfxVolume: 0.75,
  musicVolume: 0.35,
  autoDuckOnVoice: true,
  reducedMotion: false,
  textSpeed: 'normal',
  autoPlay: true,
  effects: 'full',
  chatEffort: 'medium',
  chatMode: 'auto',
  studioDock: DOCK.usual,
  studioPanel: PANEL.usual,
  libraryLook: 'shelves',
}

let cachedSnapshot: UserPreferences = readFromStorage()
const listeners = new Set<() => void>()
let storageBound = false

function readFromStorage(): UserPreferences {
  if (typeof window === 'undefined') return DEFAULT_PREFERENCES
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_PREFERENCES
    const parsed = UserPreferencesSchema.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : DEFAULT_PREFERENCES
  } catch {
    return DEFAULT_PREFERENCES
  }
}

function notifyAll(): void {
  for (const listener of listeners) {
    listener()
  }
}

function ensureStorageListener(): void {
  if (storageBound || typeof window === 'undefined') return
  storageBound = true
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY || event.key === null) {
      cachedSnapshot = readFromStorage()
      notifyAll()
    }
  })
}

export function getPreferences(): UserPreferences {
  return cachedSnapshot
}

export function updatePreferences(patch: Partial<UserPreferences>): UserPreferences {
  const next = UserPreferencesSchema.parse({ ...cachedSnapshot, ...patch })
  cachedSnapshot = next
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {
      // Ignore storage quota errors
    }
  }
  notifyAll()
  return next
}

export function subscribePreferences(listener: () => void): () => void {
  ensureStorageListener()
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function usePreferences(): UserPreferences {
  return useSyncExternalStore(subscribePreferences, getPreferences, () => DEFAULT_PREFERENCES)
}
