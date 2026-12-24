import { useEffect, useRef } from 'react'

/** Every shortcut of the studio. `mod` is ⌘ on a Mac and Ctrl elsewhere. */
export const SHORTCUTS = {
  play: ['Space'],
  back: ['ArrowLeft'],
  forward: ['ArrowRight'],
  undo: ['mod+z'],
  redo: ['mod+shift+z', 'mod+y'],
  copy: ['mod+c'],
  cut: ['mod+x'],
  paste: ['mod+v'],
  duplicate: ['mod+d'],
  remove: ['Delete', 'Backspace'],
  save: ['mod+s'],
  try: ['mod+Enter'],
  leave: ['Escape'],
  help: ['?'],
} as const
export type ShortcutId = keyof typeof SHORTCUTS
export type ShortcutActions = Partial<Record<ShortcutId, (() => void) | null>>

const BY_KEYS = new Map(
  Object.entries(SHORTCUTS).flatMap(([id, all]) =>
    all.map((keys) => [keys as string, id as ShortcutId] as const),
  ),
)
/** These work while typing too: a text box here has no undo of its own worth keeping. */
const WHILE_TYPING = new Set<ShortcutId>(['undo', 'redo', 'save', 'try'])
const TEXT = 'textarea, input:not([type="range"], [type="checkbox"]), [contenteditable]'
/** Text boxes that are not a part of the story keep every key to themselves. */
const OWN_KEYS = '[data-own-keys]'

export function shortcutOf(event: KeyboardEvent): ShortcutId | undefined {
  const { metaKey, ctrlKey, altKey, shiftKey, key, code } = event
  if (altKey || event.isComposing) return undefined
  const isMod = metaKey || ctrlKey
  // By place on the keyboard, because a Thai layout types another letter with the same key.
  const letter = /^Key([A-Z])$/.exec(code)?.[1]?.toLowerCase()
  if (isMod) return BY_KEYS.get(`mod+${shiftKey ? 'shift+' : ''}${letter ?? key}`)
  if (code === 'Space') return 'play'
  return BY_KEYS.get(shiftKey && code === 'Slash' ? '?' : key)
}

function isTaken(id: ShortcutId, target: Element | null): boolean {
  // Closed pickers stay in the page, so only what can be seen counts.
  const isAsking = [...document.querySelectorAll('[role="dialog"]')].some((el) =>
    el.checkVisibility(),
  )
  if (isAsking || target?.closest(OWN_KEYS)) return true
  if (target?.matches(TEXT)) return !WHILE_TYPING.has(id)
  if (id === 'back' || id === 'forward') return target?.matches('[type="range"]') ?? false
  // Whoever walks the page by keyboard presses buttons with the space bar.
  if (id === 'play')
    return target?.matches('button:focus-visible, a:focus-visible, [type="checkbox"]') ?? false
  if (id === 'copy' || id === 'cut') return !getSelection()?.isCollapsed
  return false
}

export function useShortcuts(actions: ShortcutActions) {
  const latest = useRef(actions)
  latest.current = actions
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const id = shortcutOf(event)
      const act = id && latest.current[id]
      if (!act || isTaken(id, event.target instanceof Element ? event.target : null)) return
      event.preventDefault()
      act()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
