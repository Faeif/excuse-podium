import { type AssetId, assetSrcSet, assetUrl, hasAsset } from '@ep/assets'
import type { PlacedThing } from '@ep/contracts'
import type { CSSProperties, ReactNode } from 'react'

const pictureOf = (asset: string) => (hasAsset(asset) ? (asset as AssetId) : null)

/** Where a thing stands in the picture of its place. */
export const thingStyle = ({
  x,
  y,
  size,
}: Pick<PlacedThing, 'x' | 'y' | 'size'>): CSSProperties => ({
  left: `${x}%`,
  top: `${y}%`,
  height: `${size}%`,
})
export const THING_BOX = 'absolute w-max -translate-x-1/2 -translate-y-full'

/** A thing in the light of the place, with its shadow. Fills the height of the box it is in. */
export function ThingPicture({
  thing: { asset, turn = 0, flip, flat },
  light,
  children,
}: {
  thing: Pick<PlacedThing, 'asset' | 'turn' | 'flip' | 'flat'>
  light?: string | undefined
  children?: ReactNode
}) {
  const id = pictureOf(asset)
  if (!id) return null
  const mask = `url("${assetUrl(id, 480)}")`
  return (
    <span className="relative block h-full">
      {!flat && (
        <span
          aria-hidden="true"
          className="absolute inset-x-[4%] -bottom-[4%] h-[14%] rounded-oval bg-ink/60 blur-[0.35rem]"
        />
      )}
      <span
        className="relative block h-full"
        style={{ transform: `rotate(${turn}deg) scaleX(${flip ? -1 : 1})` }}
      >
        <img
          src={assetUrl(id, 480)}
          srcSet={assetSrcSet(id)}
          sizes="20rem"
          alt=""
          draggable={false}
          className="h-full w-auto max-w-none"
        />
        {light && (
          <span
            aria-hidden="true"
            data-light
            className="absolute inset-0 mix-blend-multiply [mask-repeat:no-repeat] [mask-size:100%_100%]"
            style={{ backgroundColor: light, maskImage: mask }}
          />
        )}
      </span>
      {children}
    </span>
  )
}

/** The same picture inside a box of any shape, as in a bag or a list. */
export function ItemPicture({
  asset,
  className = 'size-full',
}: {
  asset: string
  className?: string
}) {
  const id = pictureOf(asset)
  return id ? (
    <img
      src={assetUrl(id, 480)}
      alt=""
      draggable={false}
      className={`block object-contain ${className}`}
    />
  ) : null
}
