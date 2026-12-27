import { readFileSync } from 'node:fs'
import { RECIPE_IDS } from '@ep/contracts'
import { z } from 'zod'

const Usd = z.number().positive()
const Count = z.number().int().positive()
const Tokens = z.strictObject({ input: Count, output: Count })

export const StoryChatRules = z.strictObject({
  /** What a coin is worth in AI cost. */
  usdPerCoin: Usd,
  dailyUsd: Usd,
  /** Higher daily safety circuit-breaker for paying users so free-tier caps never block paid coins. */
  paidDailyUsd: Usd,
  maxRounds: Count,
  budgetCoins: z.strictObject({ min: Count, default: Count, max: Count }),
  messagesPerHour: Count,
  defaultModel: z.string(),
  recommended: z.array(z.string()).min(1),
  /** For the price shown before anything is sent. */
  typicalTokens: z.strictObject({ edit: Tokens, story: Tokens }),
  /** Added to the instructions while the creator wants a plan first. */
  planning: z.string().min(1),
  thinking: z.string().min(1),
  /** What an AI app that somebody connected reads before it uses the tools. */
  connector: z.string().min(1),
  recipes: z.record(z.enum(RECIPE_IDS), z.string().min(1)),
})
export type StoryChatRules = z.infer<typeof StoryChatRules>

export const loadStoryChatRules = (): StoryChatRules =>
  StoryChatRules.parse(
    JSON.parse(readFileSync(new URL('../story-chat.json', import.meta.url), 'utf8')),
  )
