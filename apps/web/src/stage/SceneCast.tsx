import type { CastPose } from '@ep/contracts'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { blockScene } from './blocking.ts'
import { CastRig } from './CastRig.tsx'

export interface SceneActor {
  id: string
  name: string
  pose: CastPose
  /** Picture for a character outside the official stages. */
  asset?: string
  /** Goes where its moves say, instead of where the stage would put it. */
  isPlaced?: boolean
}

interface SceneCastProps {
  stageId?: string
  actors: readonly SceneActor[]
  speakerId: string | null
  isSpeaking?: boolean
  getVoiceRmsLevel?: () => number
  /** Snaps in on the speaker, for the moment they are caught out. */
  closeUp?: boolean
  /** Has the shape of a phone on a large screen: only whoever is in front fits. */
  isNarrow?: boolean
  className?: string
}

const CLOSE_UP_SCALE = 1.14

export function SceneCast({
  stageId,
  actors,
  speakerId,
  isSpeaking = false,
  getVoiceRmsLevel,
  closeUp = false,
  isNarrow = false,
  className = '',
}: SceneCastProps) {
  const reducedMotion = useReducedMotion()
  const marks = blockScene(
    actors.map(({ id }) => id),
    speakerId,
  )
  return (
    <div className={`pointer-events-none isolate ${className}`}>
      <AnimatePresence>
        {marks.map((mark, index) => {
          const actor = actors[index]
          if (!actor) return null
          const { isPlaced } = actor
          const x = isPlaced ? 0 : mark.x
          const usual = closeUp && mark.id === speakerId ? CLOSE_UP_SCALE : mark.scale
          const scale = isPlaced ? 1 : usual
          const offstage = { x: `${mark.x + Math.sign(mark.x) * 12}%`, y: '6%', opacity: 0 }
          return (
            <motion.div
              key={mark.id}
              data-front={mark.front}
              initial={reducedMotion ? false : { ...offstage, scale }}
              animate={{ x: `${x}%`, y: '0%', opacity: 1, scale }}
              exit={reducedMotion ? { opacity: 0 } : offstage}
              transition={
                reducedMotion || isPlaced
                  ? { duration: 0 }
                  : { type: 'spring', stiffness: 210, damping: 24, delay: mark.front ? 0 : 0.12 }
              }
              className={`absolute inset-0 flex origin-bottom items-end justify-center ${
                mark.front
                  ? 'z-10'
                  : isPlaced
                    ? ''
                    : `brightness-50 ${isNarrow ? 'hidden' : 'max-md:hidden'}`
              }`}
            >
              <div
                data-actor={actor.id}
                className="flex size-full origin-bottom items-end justify-center transition-transform duration-normal motion-reduce:transition-none"
              >
                <CastRig
                  stageId={stageId}
                  castId={actor.id}
                  castName={actor.name}
                  pose={actor.pose}
                  asset={actor.asset}
                  isSpeaking={isSpeaking && mark.id === speakerId}
                  getVoiceRmsLevel={getVoiceRmsLevel}
                  size="scene"
                />
              </div>
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}
