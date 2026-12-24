import { assetUrl } from '@ep/assets'
import { isDrawn } from './library.ts'

/** The small picture beside an option. */
export function Thumb({ id, isPlace = false }: { id: string; isPlace?: boolean }) {
  if (!isDrawn(id)) return null
  return (
    <img
      src={assetUrl(id, 256)}
      alt=""
      className={`h-8 shrink-0 rounded-sm bg-cream object-cover ${isPlace ? 'w-14' : 'w-8 object-top'}`}
    />
  )
}
