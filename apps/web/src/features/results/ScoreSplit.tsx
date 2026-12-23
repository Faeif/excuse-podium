import type { GameRules, ScoreEntry } from '@ep/contracts'
import { useTranslation } from 'react-i18next'

/** Where a total came from, so nobody has to guess who gave it. */
export function ScoreSplit({ score, rules }: { score: ScoreEntry; rules: GameRules }) {
  const { t } = useTranslation('host')
  const { aiWeight, crowdWeight } = rules.scoring
  if (score.crowdScore === 0) return t('results.aiOnly')
  return t('results.aiSplit', {
    ai: score.aiScore,
    crowd: score.crowdScore,
    aiShare: Math.round(aiWeight * 100),
    crowdShare: Math.round(crowdWeight * 100),
  })
}
