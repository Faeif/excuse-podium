import { assetUrl } from '@ep/assets'
import { type CreatedStory, FINISH, type StoryProblem } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Board, BoardButton } from '../../ui/Board.tsx'
import { isDrawn } from './library.ts'
import { type MapNode, mapStory } from './storyMap.ts'
import { chosen, useStudioContext } from './studioContext.ts'

const WIDTH = 132
const HEIGHT = 76
const GAP_X = 48
const GAP_Y = 14
const EDGE = 12

const left = ({ column }: MapNode) => EDGE + column * (WIDTH + GAP_X)
const top = ({ row }: MapNode) => EDGE + row * (HEIGHT + GAP_Y)

function curve(from: MapNode, to: MapNode) {
  const [x1, y1] = [left(from) + WIDTH, top(from) + HEIGHT / 2]
  const [x2, y2] = [left(to), top(to) + HEIGHT / 2]
  // A way back to an earlier scene bends wide, so it does not hide behind the cards.
  const bend = x2 > x1 ? (x2 - x1) / 2 : GAP_X
  return `M${x1},${y1} C${x1 + bend},${y1} ${x2 - bend},${y2} ${x2},${y2}`
}

const open = ({ id }: MapNode) => ({ tab: 'scenes' as const, scene: id, line: 0 })
/** A phone shows either the map or what was opened on it. */
const isDesktop = () => window.matchMedia('(min-width: 64rem)').matches

/** The whole story from left to right. Tapping a scene opens it. */
export function StoryMap({ problems }: { problems: readonly StoryProblem[] }) {
  const studio = useStudioContext()
  const { story, spot, goTo } = studio
  const { t } = useTranslation('studio')
  const { nodes, edges, columns, rows } = mapStory(story)
  const at = (id: string) => nodes.find((node) => node.id === id)
  const current = chosen(studio).scene.id
  const here = at(spot.tab === 'endings' ? FINISH : current)
  const isBroken = (id: string) => problems.some((problem) => problem.at === id)
  const size = {
    width: 2 * EDGE + columns * (WIDTH + GAP_X) - GAP_X,
    height: 2 * EDGE + rows * (HEIGHT + GAP_Y) - GAP_Y,
  }
  return (
    <Board
      size={size}
      current={here && { x: left(here), y: top(here), width: WIDTH, height: HEIGHT }}
      isSmall={!spot.isWide}
      className={spot.isWide ? 'flex-1' : 'h-32 shrink-0 lg:h-(--dock) lg:max-h-[70%]'}
      tools={
        <BoardButton
          label={t(spot.isWide ? 'map.shrink' : 'map.grow')}
          isOn={spot.isWide}
          onClick={() => goTo({ isWide: !spot.isWide })}
        >
          ⤢
        </BoardButton>
      }
    >
      <nav aria-label={t('map.label')}>
        <svg {...size} aria-hidden="true" className="absolute inset-0 fill-none">
          {edges.map(({ from, to }) => {
            const [start, end] = [at(from), at(to)]
            if (!start || !end) return null
            const isLit = spot.tab === 'scenes' && from === current
            return (
              <path
                key={`${from}-${to}`}
                d={curve(start, end)}
                className={isLit ? 'stroke-marquee stroke-3' : 'stroke-cream/30 stroke-2'}
              />
            )
          })}
        </svg>
        {nodes.map((node) =>
          node.id === FINISH ? (
            <button
              key={node.id}
              type="button"
              aria-current={spot.tab === 'endings'}
              onClick={() => goTo({ tab: 'endings' })}
              style={{ left: left(node), top: top(node), width: WIDTH, height: HEIGHT }}
              className="absolute cursor-pointer rounded-md border-3 border-saved bg-ink-soft font-display text-label font-black text-saved hover:brightness-125 focus-visible:outline-3 focus-visible:outline-cream aria-current:bg-saved aria-current:text-ink"
            >
              {t('map.endings', { count: story.endings.length })}
            </button>
          ) : (
            <SceneCard
              key={node.id}
              node={node}
              story={story}
              isCurrent={spot.tab === 'scenes' && node.id === current}
              isBroken={isBroken(node.id)}
              onOpen={() => goTo({ ...open(node), isWide: spot.isWide && isDesktop() })}
            />
          ),
        )}
      </nav>
    </Board>
  )
}

interface SceneCardProps {
  node: MapNode
  story: CreatedStory
  isCurrent: boolean
  isBroken: boolean
  onOpen: () => void
}

function SceneCard({ node, story, isCurrent, isBroken, onOpen }: SceneCardProps) {
  const { t } = useTranslation('studio')
  const index = story.scenes.findIndex(({ id }) => id === node.id)
  const scene = story.scenes[index]
  if (!scene) return null
  return (
    <button
      type="button"
      aria-current={isCurrent}
      onClick={onOpen}
      style={{ left: left(node), top: top(node), width: WIDTH, height: HEIGHT }}
      className="absolute isolate flex cursor-pointer flex-col justify-end overflow-hidden rounded-md border-3 border-cream/25 bg-ink-soft p-1.5 text-left transition-[border-color] hover:border-cream focus-visible:outline-3 focus-visible:outline-cream aria-current:border-marquee"
    >
      {isDrawn(scene.backdrop) && (
        <img
          src={assetUrl(scene.backdrop, 256)}
          alt=""
          className="absolute inset-0 -z-10 size-full object-cover brightness-50"
        />
      )}
      <span className="truncate font-display text-caption font-bold text-cream">
        {scene.name || t('map.scene', { number: index + 1 })}
      </span>
      {isBroken && (
        <span className="absolute top-1 right-1 rounded-pill bg-onair px-1.5 font-display text-caption font-black text-cream">
          <span aria-hidden="true">!</span>
          <span className="sr-only">{t('map.broken')}</span>
        </span>
      )}
    </button>
  )
}
