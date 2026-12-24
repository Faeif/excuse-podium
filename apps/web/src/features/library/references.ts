import { assetUrl } from '@ep/assets'
import { type OwnPicture, type PictureKind, REFERENCE_LIMIT, readOwnAsset } from '@ep/contracts'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import { isDrawn, libraryKey } from '../studio/library.ts'

export interface Reference {
  asset: string
  name: string
  kind: PictureKind
  /** Brought along by its owner, and so not seen by the AI until now. */
  isNew: boolean
}

/** What a picture is called and shows, or nothing when it is gone. */
export function useReference(own: readonly OwnPicture[]) {
  const { t } = useTranslation('library')
  return (asset: string): Reference | null => {
    const named = readOwnAsset(asset)
    if (!named) {
      if (!isDrawn(asset)) return null
      const kind = asset.startsWith('backdrop.') ? 'place' : 'character'
      return { asset, name: t(libraryKey(asset) as never) as string, kind, isNew: false }
    }
    const mine = own.find(({ id }) => id === named.id)
    return mine ? { asset, name: mine.name, kind: mine.kind, isNew: !mine.isDrawn } : null
  }
}

export const pictureUrl = (asset: string, width: number) =>
  assetUrl(asset as `own.${string}`, width)

const Draft = z.object({
  wish: z.string(),
  name: z.string(),
  refs: z.array(z.string()).max(REFERENCE_LIMIT),
})
export type DrawDraft = z.infer<typeof Draft>
const EMPTY: DrawDraft = { wish: '', name: '', refs: [] }
const keyFor = (kind: PictureKind) => `ep.draw.${kind}`

function read(kind: PictureKind): DrawDraft {
  try {
    const kept = Draft.safeParse(JSON.parse(localStorage.getItem(keyFor(kind)) ?? 'null'))
    return kept.success ? kept.data : EMPTY
  } catch {
    return EMPTY
  }
}

function write(kind: PictureKind, draft: DrawDraft | null) {
  try {
    if (draft) localStorage.setItem(keyFor(kind), JSON.stringify(draft))
    else localStorage.removeItem(keyFor(kind))
  } catch {
    // Without room on the device it is only gone when the dialog closes.
  }
}

/** What was typed stays on the device until it is drawn, also when the dialog closes. */
export function useDrawDraft(kind: PictureKind, refs: readonly string[] | undefined) {
  const [draft, setDraft] = useState<DrawDraft>(() =>
    refs ? { ...EMPTY, refs: [...refs] } : read(kind),
  )
  const change = (part: Partial<DrawDraft>) => {
    const next = { ...draft, ...part }
    setDraft(next)
    write(kind, next)
  }
  return { draft, change, forget: () => write(kind, null) }
}
