import { ChatEffort, ChatMode } from '@ep/contracts'
import { useSyncExternalStore } from 'react'
import { z } from 'zod'

const STORAGE_KEY = 'ep.preferences.v1'

export const TEXT_SPEEDS = ['slow', 'normal', 'fast', 'instant'] as const
export type TextSpeed = (typeof TEXT_SPEEDS)[number]

export const EFFECT_LEVELS = ['full', 'light', 'off'] as const
export type EffectLevel = (typeof EFFECT_LEVELS)[number]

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
