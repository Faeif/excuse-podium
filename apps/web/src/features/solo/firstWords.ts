const KEY = 'ep.first-words.v1'

/** What somebody typed before they opened the story waits for them at its first question. */
export const keepFirstWords = (story: string, text: string) =>
  sessionStorage.setItem(KEY, JSON.stringify([story, text]))

export function readFirstWords(story: string): string {
  try {
    const [of, text] = JSON.parse(sessionStorage.getItem(KEY) ?? '[]')
    return of === story && typeof text === 'string' ? text : ''
  } catch {
    return ''
  }
}

export const dropFirstWords = () => sessionStorage.removeItem(KEY)
