import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'

const AiPrompt = z
  .object({
    system: z.array(z.string().min(1)).min(1),
    temperature: z.number().min(0).max(2),
    maxOutputTokens: z.number().int().positive(),
    timeoutMs: z.number().int().positive(),
  })
  .strict()
export type AiPrompt = z.infer<typeof AiPrompt>

function loadPrompt(name: string): AiPrompt {
  const path = fileURLToPath(new URL(`../prompts/${name}.json`, import.meta.url))
  return AiPrompt.parse(JSON.parse(readFileSync(path, 'utf8')))
}

export const loadSoloJudgePrompt = (): AiPrompt => loadPrompt('solo-judge')
export const loadSoloChatPrompt = (): AiPrompt => loadPrompt('solo-chat')
export const loadSoloAsidePrompt = (): AiPrompt => loadPrompt('solo-aside')
export const loadSoloGroupPrompt = (): AiPrompt => loadPrompt('solo-group')
export const loadStoryCheckPrompt = (): AiPrompt => loadPrompt('story-check')
export const loadPosterCheckPrompt = (): AiPrompt => loadPrompt('poster-check')
export const loadPictureCheckPrompt = (): AiPrompt => loadPrompt('picture-check')
export const loadClipCheckPrompt = (): AiPrompt => loadPrompt('clip-check')
export const loadStoryChatPrompt = (): AiPrompt => loadPrompt('story-chat')
