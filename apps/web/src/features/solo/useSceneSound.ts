import { sceneSoundOf } from '@ep/assets'
import { useEffect, useRef } from 'react'
import type { HostAudioMixer } from '../../sfx/mixer.ts'
import { createAirDeck, createThemeDeck, type ThemeId } from '../../sfx/sceneSound.ts'

/** Gives each place its own music and background noise. */
export function useSceneSound(
  mixer: HostAudioMixer,
  soundOn: boolean,
  backdrop: string | undefined,
  mood?: ThemeId | 'quiet',
) {
  const decks = useRef<{
    theme: ReturnType<typeof createThemeDeck>
    air: ReturnType<typeof createAirDeck>
  }>(null)
  // The mixer throws its audio graph away when the page closes, so the decks go with it.
  useEffect(
    () => () => {
      void decks.current?.theme(null)
      void decks.current?.air(null)
      decks.current = null
    },
    [],
  )

  useEffect(() => {
    const place = sceneSoundOf(backdrop ?? '')
    if (!soundOn || !place) return
    const ctx = mixer.ensureUnlocked()
    const output = mixer.getMusicBus()
    if (!ctx || !output) return
    decks.current ??= { theme: createThemeDeck(ctx, output), air: createAirDeck(ctx, output) }
    void decks.current.theme(mood === 'quiet' ? null : (mood ?? place.theme))
    void decks.current.air(place.air)
  }, [mixer, soundOn, backdrop, mood])
}
