import { randomBytes } from 'node:crypto'
import type { CreatedStory } from '@ep/contracts'
import { type AiPrompt, loadPosterCheckPrompt, loadStoryCheckPrompt } from '@ep/scenarios'
import { z } from 'zod'
import type { ApiEnv } from '../lib/env.ts'
import { askAi } from './aiWriter.ts'
import { checkSafeText } from './textSafety.ts'

const Verdict = z.object({
  refuse: z.enum(['sexual', 'minor', 'real-person', 'harm', 'hate', 'adult']).nullable(),
})

type Refusal = NonNullable<z.infer<typeof Verdict>['refuse']>
type Ai = { env: ApiEnv; onFailure: (reason: string) => void; fetchFn?: typeof fetch | undefined }

/** Goes by single words only when no AI answers. */
async function judge(
  prompt: AiPrompt,
  material: object,
  ai: Ai,
): Promise<Refusal | 'words' | null> {
  const mark = `STORY_${randomBytes(6).toString('hex')}`
  const text = JSON.stringify(material)
  const verdict = await askAi({
    env: ai.env,
    onFailure: ai.onFailure,
    ...(ai.fetchFn && { fetchFn: ai.fetchFn }),
    prompt,
    messages: { system: prompt.system.join('\n'), user: `<${mark}>${text}</${mark}>` },
    read: (json) => Verdict.parse(json),
  })
  if (verdict) return verdict.refuse
  return checkSafeText(text) && 'words'
}

/** What everyone sees of a story, also one they are too young to play. */
const posterOf = ({ title, tagline, synopsis, cast }: CreatedStory) => ({
  title,
  tagline,
  synopsis,
  cast: cast.map(({ name, about }) => ({ name, about })),
})

/** Why a story may not go out to the players it is for, or nothing. */
export async function whyNotForPlayers(
  story: CreatedStory,
  ai: Ai,
): Promise<Refusal | 'words' | null> {
  const whole = judge(loadStoryCheckPrompt(), story, ai)
  if (!story.adult) return whole
  const [inside, poster] = await Promise.all([
    whole,
    judge(loadPosterCheckPrompt(), posterOf(story), ai),
  ])
  if (inside && inside !== 'adult') return inside
  return poster && 'adult'
}
