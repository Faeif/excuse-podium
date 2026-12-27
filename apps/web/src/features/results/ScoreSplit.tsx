import { type GameRules, SCORE_MAX_TOTAL, type ScoreEntry } from '@ep/contracts'
import { useTranslation } from 'react-i18next'

/** Where a total came from, so nobody has to guess who gave it. */
export function ScoreSplit({ score, rules }: { score: ScoreEntry; rules: GameRules }) {
  const { t } = useTranslation('host')
  if (score.crowdScore === 0) return t('results.aiOnly')
  const max = Math.round((rules.scoring.aiWeight + rules.scoring.crowdWeight) * SCORE_MAX_TOTAL)
  return t('results.aiSplit', {
    ai: score.aiScore,
    crowd: score.crowdScore,
    max,
  })
}
