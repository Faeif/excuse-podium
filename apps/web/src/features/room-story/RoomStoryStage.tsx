import type { RoomStory, SoloTurnResponse } from '@ep/contracts'
import { motion } from 'motion/react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { keepThaiWords } from '../../lib/thaiWrap.ts'
import { Button } from '../../ui/Button.tsx'
import { EndingCard } from '../solo/SoloEnding.tsx'
import { StoryTeller } from '../solo/StoryTeller.tsx'

interface RoomStoryStageProps {
  story: RoomStory
  turn: SoloTurnResponse
  isOpening: boolean
  /** Everybody has seen it. */
  onDone: () => void
}

/** The story on the big screen, for the whole room to watch together. */
export function RoomStoryStage({ story, turn: told, isOpening, onDone }: RoomStoryStageProps) {
  const { t } = useTranslation('host')
  // Every update of the room brings an equal copy, which would start the scene over.
  const [turn] = useState(told)
  const [beat, setBeat] = useState(0)
  const { next } = turn
  return (
    <StoryTeller
      turn={turn}
      beat={beat}
      past={[]}
      onReadTo={setBeat}
      verdict={!isOpening && <Decided story={story} />}
      ending={
        next.kind === 'ending' && (
          <section className="relative z-20 flex flex-col items-center gap-4 p-4 pb-6 text-center">
            <EndingCard ending={next} />
            <Button size="lg" autoFocus onClick={onDone}>
              {t('story.again')}
            </Button>
          </section>
        )
      }
    >
      {() =>
        next.kind === 'answer' && (
          <section className="relative z-20 flex w-full max-w-3xl flex-col items-center gap-4 text-center">
            <h2 className="font-display text-title font-black text-marquee md:text-heading">
              {keepThaiWords(next.prompt)}
            </h2>
            <Button size="lg" autoFocus onClick={onDone}>
              {t(isOpening ? 'story.begin' : 'story.nextRound')}
            </Button>
          </section>
        )
      }
    </StoryTeller>
  )
}

/** Whose excuse took the story here, and whether it worked. */
function Decided({ story: { champion, believed } }: { story: RoomStory }) {
  const { t } = useTranslation('host')
  const key = champion ? (believed ? 'story.believed' : 'story.doubted') : 'story.silent'
  return (
    <motion.p
      role="status"
      initial={{ scale: 1.8, rotate: 6, opacity: 0 }}
      animate={{ scale: 1, rotate: -2, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 460, damping: 20 }}
      className={`rounded-md border-3 border-ink px-4 py-2 font-display text-lead font-black ${believed ? 'bg-saved text-ink' : 'bg-onair text-cream'}`}
    >
      {t(key, { name: champion?.name, points: champion?.points })}
    </motion.p>
  )
}
