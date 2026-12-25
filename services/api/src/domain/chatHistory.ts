import type { StoryChatMessage } from '@ep/contracts'
import type { ChatMessage } from '../adapters/openRouterChat.ts'

/** The newest messages are read word by word. */
const WHOLE = 12
/** Older ones are cut in groups, so that most turns begin exactly like the one before. */
const GROUP = 10
const GIST = 600

const gistOf = (text: string) => (text.length > GIST ? `${text.slice(0, GIST)} […]` : text)

/**
 * What was said before, short enough to pay for and the same from turn to turn: a provider
 * charges a fraction for a beginning it has already read.
 */
export function historyFor(earlier: readonly StoryChatMessage[]): ChatMessage[] {
  const cut = Math.floor(Math.max(0, earlier.length - WHOLE) / GROUP) * GROUP
  return earlier.map(({ from, text }, i) => {
    const said = i < cut ? gistOf(text) : text
    const content =
      i === earlier.length - 1
        ? [{ type: 'text' as const, text: said, cache_control: { type: 'ephemeral' as const } }]
        : said
    return from === 'ai' ? { role: 'assistant', content } : { role: 'user', content }
  })
}
