import { type DrawModels, type LibraryView, type PictureKind, REFERENCE_LIMIT } from '@ep/contracts'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Board } from '../../ui/Board.tsx'
import { Button } from '../../ui/Button.tsx'
import { MakerLogo } from '../../ui/Logo.tsx'
import { makerOf } from '../../ui/makers.ts'
import { DrawDialog } from './DrawDialog.tsx'
import { layOutPictures, type PlacedPicture, type Wire } from './pictureBoard.ts'
import { pictureUrl, useReference } from './references.ts'
import { useDrawModels } from './useDrawing.ts'

const WIDTH = 208
const HEIGHT = 292
const GAP_X = 72
const GAP_Y = 24
const EDGE = 20
/** Where wires meet a card: the middle of its picture. */
const PORT = 112

const left = ({ column }: PlacedPicture) => EDGE + column * (WIDTH + GAP_X)
const top = ({ row }: PlacedPicture) => EDGE + row * (HEIGHT + GAP_Y)

interface PictureBoardProps {
  library: LibraryView
  onChanged: () => void
}

/** Where every picture came from, and the place to go on from any of them. */
export function PictureBoard({ library, onChanged }: PictureBoardProps) {
  const { t } = useTranslation('studio')
  const { pictures, styles } = library
  const [drawing, setDrawing] = useState<{ kind: PictureKind; refs?: string[] } | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const models = useDrawModels()
  const { placed, wires, columns, rows } = useMemo(() => layOutPictures(pictures), [pictures])
  const size = {
    width: 2 * EDGE + Math.max(1, columns) * (WIDTH + GAP_X) - GAP_X,
    height: 2 * EDGE + Math.max(1, rows) * (HEIGHT + GAP_Y) - GAP_Y,
  }
  const toggle = (asset: string) =>
    setPicked((now) =>
      now.includes(asset)
        ? now.filter((it) => it !== asset)
        : [...now, asset].slice(-REFERENCE_LIMIT),
    )
  const start = (kind: PictureKind) =>
    setDrawing(picked.length > 0 ? { kind, refs: picked } : { kind })
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => start('character')}>{t('draw.open.character')}</Button>
        <Button variant="secondary" onClick={() => start('place')}>
          {t('draw.open.place')}
        </Button>
        <p role="status" className="text-label text-cream-dim">
          {picked.length > 0 ? t('board.picked', { count: picked.length }) : t('board.hint')}
        </p>
      </div>
      {placed.length === 0 ? (
        <p className="rounded-card border-3 border-dashed border-cream/20 py-24 text-center text-body text-cream-dim">
          {t('board.empty')}
        </p>
      ) : (
        <Board size={size} className="h-[70dvh] overflow-hidden rounded-card border-3 border-ink">
          <Wires size={size} placed={placed} wires={wires} />
          <ul aria-label={t('board.label')}>
            {placed.map((it) => (
              <PictureCard
                key={it.asset}
                it={it}
                library={library}
                models={models}
                isPicked={picked.includes(it.asset)}
                onPick={() => toggle(it.asset)}
              />
            ))}
          </ul>
        </Board>
      )}
      {drawing && (
        <DrawDialog
          {...drawing}
          own={pictures}
          hasOwnStyle={styles > 0 && pictures.some(({ isStyle }) => isStyle)}
          onDrawn={() => {
            setPicked([])
            onChanged()
          }}
          onClose={() => setDrawing(null)}
        />
      )}
    </div>
  )
}

interface WiresProps {
  size: { width: number; height: number }
  placed: readonly PlacedPicture[]
  wires: readonly Wire[]
}

function Wires({ size, placed, wires }: WiresProps) {
  const at = new Map(placed.map((it) => [it.asset, it]))
  return (
    <svg {...size} aria-hidden="true" className="absolute inset-0 fill-none">
      {wires.map(({ from, to }) => {
        const [start, end] = [at.get(from), at.get(to)]
        if (!start || !end) return null
        const [x1, y1] = [left(start) + WIDTH, top(start) + PORT]
        const [x2, y2] = [left(end), top(end) + PORT]
        const bend = (x2 - x1) / 2
        return (
          <g key={`${from}-${to}`}>
            <path
              d={`M${x1},${y1} C${x1 + bend},${y1} ${x2 - bend},${y2} ${x2},${y2}`}
              className="stroke-marquee/70 stroke-2"
            />
            <circle cx={x1} cy={y1} r="5" className="fill-marquee" />
            <circle cx={x2} cy={y2} r="5" className="fill-marquee" />
          </g>
        )
      })}
    </svg>
  )
}

interface PictureCardProps {
  it: PlacedPicture
  library: LibraryView
  models: DrawModels | 'loading' | 'closed'
  isPicked: boolean
  onPick: () => void
}

function PictureCard({ it, library, models, isPicked, onPick }: PictureCardProps) {
  const { t } = useTranslation('studio')
  const picture = useReference(library.pictures)(it.asset)
  if (!picture) return null
  const recipe = it.own?.recipe
  const model =
    recipe &&
    ((typeof models === 'object' && models.find(({ id }) => id === recipe.model)) || {
      id: recipe.model,
      name: recipe.model.split('/').at(-1) ?? recipe.model,
    })
  const origin = !it.own ? 'game' : it.own.isDrawn ? 'ai' : 'brought'
  return (
    <li style={{ left: left(it), top: top(it), width: WIDTH, height: HEIGHT }} className="absolute">
      <button
        type="button"
        aria-pressed={isPicked}
        aria-label={t('board.pick', { name: picture.name })}
        onClick={onPick}
        className="flex size-full cursor-pointer flex-col overflow-hidden rounded-md border-3 border-cream/20 bg-ink-soft text-left hover:border-cream focus-visible:outline-3 focus-visible:outline-cream aria-pressed:border-marquee"
      >
        <span className="flex h-8 w-full shrink-0 items-center gap-1.5 px-2 text-caption text-cream-dim">
          {model && <MakerLogo maker={makerOf(model)} className="size-4" />}
          <span className="truncate">{model ? model.name : t(`board.from.${origin}`)}</span>
        </span>
        <img
          src={pictureUrl(it.asset, 512)}
          alt=""
          loading="lazy"
          className={`h-40 w-full shrink-0 bg-cream ${picture.kind === 'place' ? 'object-cover' : 'object-contain'}`}
        />
        <span className="flex min-h-0 flex-1 flex-col gap-0.5 px-2 py-1.5">
          <span className="truncate font-display text-label font-bold">{picture.name}</span>
          <span className="line-clamp-2 text-caption text-cream-dim">{recipe?.wish}</span>
        </span>
      </button>
    </li>
  )
}
