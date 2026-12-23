import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'

const EpisodeDraftPrompt = z
  .object({
    system: z.array(z.string().min(1)).min(1),
    temperature: z.number().min(0).max(2),
    maxOutputTokens: z.number().int().positive(),
    timeoutMs: z.number().int().positive(),
  })
  .strict()
export type EpisodeDraftPrompt = z.infer<typeof EpisodeDraftPrompt>

export function loadEpisodeDraftPrompt(): EpisodeDraftPrompt {
  const path = fileURLToPath(new URL('../prompts/episode-draft.json', import.meta.url))
  return EpisodeDraftPrompt.parse(JSON.parse(readFileSync(path, 'utf8')))
}
