import type { ActorRig, ActorVisual, CastPose } from '@ep/contracts'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { memo } from 'react'
import { blockScene } from './blocking.ts'
import { CastRig } from './CastRig.tsx'
import type { OnStage } from './standing.ts'

export interface SceneActor {
  id: string
  name: string
  pose: CastPose
  /** Picture for a character outside the official stages. */
  asset?: string
  /** Optional multi-style procedural / 3D / motion visual config. */
  visual?: ActorVisual | undefined
  /** Optional custom-2d actor rig matching `visual.rigId`. */
  customRig?: ActorRig | undefined
  /** Goes where its moves say, instead of where the stage would put it. */
  isPlaced?: boolean
  spot?: OnStage['spot']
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
/** Who listens is less lit, and who stands further back even less. */
const SHADE = { near: 'z-10', front: 'z-1 brightness-60', back: 'brightness-40' } as const

export const SceneCast = memo(function SceneCast({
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
    Object.fromEntries(actors.map(({ id, spot }) => [id, spot])),
  )
  return (
    <div className={`pointer-events-none isolate ${className}`}>
      <AnimatePresence>
        {marks.map((mark, index) => {
          const actor = actors[index]
          if (!actor) return null
          const { isPlaced, spot } = actor
          const x = isPlaced ? 0 : mark.x
          const usual = closeUp && mark.id === speakerId ? CLOSE_UP_SCALE : mark.scale
          const scale = isPlaced ? 1 : usual
          const offstage = { x: `${mark.x + Math.sign(mark.x) * 12}%`, y: '6%', opacity: 0 }
          return (
            <motion.div
              key={mark.id}
              data-front={mark.front}
              data-x={x}
              initial={reducedMotion ? false : { ...offstage, scale }}
              animate={{ x: `${x}%`, y: '0%', opacity: 1, scale }}
              exit={reducedMotion ? { opacity: 0 } : offstage}
              transition={
                reducedMotion || isPlaced
                  ? { duration: 0 }
                  : { type: 'spring', stiffness: 210, damping: 24, delay: mark.front ? 0 : 0.12 }
              }
              className={`absolute inset-0 flex origin-bottom items-end justify-center ${
                mark.front || isPlaced ? '' : SHADE[mark.row]
              } ${mark.front && mark.row !== 'back' ? 'z-10' : ''} ${
                // A narrow stage has room for one, unless the story wants more.
                mark.front || isPlaced || spot ? '' : isNarrow ? 'hidden' : 'max-md:hidden'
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
                  visual={actor.visual}
                  customRig={actor.customRig}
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
})
