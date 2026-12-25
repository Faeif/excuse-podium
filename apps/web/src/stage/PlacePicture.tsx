import { type AssetId, assetSrcSet, assetUrl } from '@ep/assets'
import type { PlacedThing } from '@ep/contracts'
import { useSceneLight } from './sceneLight.ts'
import { THING_BOX, ThingPicture, thingStyle } from './ThingPicture.tsx'

/**
 * A place with everything that lies in it, as large as the whole picture needs to be to fill the
 * nearest container, so that shots can pan over it and things stay where they were put.
 */
export function PlacePicture({
  backdrop,
  things = [],
  sizes = '(orientation: portrait) 150vh, 100vw',
  className = '',
}: {
  backdrop: AssetId
  things?: readonly PlacedThing[] | undefined
  sizes?: string
  className?: string
}) {
  const { onLoad, lightAt } = useSceneLight()
  return (
    <div
      data-stage="picture"
      className={`absolute top-1/2 left-1/2 h-[max(100cqh,66.67cqw)] w-[max(100cqw,150cqh)] -translate-1/2 ${className}`}
    >
      <img
        src={assetUrl(backdrop, 1536)}
        srcSet={assetSrcSet(backdrop)}
        sizes={sizes}
        alt=""
        onLoad={({ currentTarget }) => things.length > 0 && onLoad(currentTarget)}
        className="size-full object-cover"
      />
      {things.map((thing) => (
        <span key={thing.id} data-thing={thing.id} className={THING_BOX} style={thingStyle(thing)}>
          <ThingPicture thing={thing} light={lightAt(thing.x, thing.y, thing.size)} />
        </span>
      ))}
    </div>
  )
}
