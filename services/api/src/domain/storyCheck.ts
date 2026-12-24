import { randomBytes } from 'node:crypto'
import type { CreatedStory } from '@ep/contracts'
import { loadStoryCheckPrompt } from '@ep/scenarios'
import { z } from 'zod'
import type { ApiEnv } from '../lib/env.ts'
import { askAi } from './aiWriter.ts'
import { checkSafeText } from './textSafety.ts'

const Verdict = z.object({
  refuse: z.enum(['sexual', 'minor', 'real-person', 'harm', 'hate']).nullable(),
})

/** Why a story may not go out to everyone, or nothing. Goes by single words only when no AI answers. */
export async function whyNotForEveryone(
  story: CreatedStory,
  ai: { env: ApiEnv; onFailure: (reason: string) => void; fetchFn?: typeof fetch | undefined },
): Promise<string | null> {
  const prompt = loadStoryCheckPrompt()
  const mark = `STORY_${randomBytes(6).toString('hex')}`
  const text = JSON.stringify(story)
  const verdict = await askAi({
    env: ai.env,
    onFailure: ai.onFailure,
    ...(ai.fetchFn && { fetchFn: ai.fetchFn }),
    prompt,
    messages: { system: prompt.system.join('\n'), user: `<${mark}>${text}</${mark}>` },
    read: (json) => Verdict.parse(json),
  })
  return verdict ? verdict.refuse : checkSafeText(text)
}
