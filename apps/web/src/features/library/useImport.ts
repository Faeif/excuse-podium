import { CAST_POSES, type CastPose, type OwnPicture, type PictureKind } from '@ep/contracts'
import { useRef, useState } from 'react'
import { SaveRejected } from '../create/savedEpisodes.ts'
import { type Drawing, fileOf, openDrawing } from './drawing.ts'
import { addPicture, uploadPose } from './libraryApi.ts'
import { FIRST_PLACING, sortByPose } from './pictureFit.ts'

export type ImportStatus =
  | { step: 'choosing' }
  | { step: 'opening' }
  | { step: 'saving'; done: number; total: number }
  | { step: 'failed' | 'full' | 'unreadable' }

/** Everything between choosing files and having them in the library. */
export function useImport(kind: PictureKind, addTo?: OwnPicture) {
  const [drawings, setDrawings] = useState<Partial<Record<CastPose, Drawing>>>({})
  const [placing, setPlacing] = useState(FIRST_PLACING)
  const [isCut, setCut] = useState(true)
  const [details, setDetails] = useState({ name: addTo?.name ?? '', artist: '', isMine: false })
  const [status, setStatus] = useState<ImportStatus>({ step: 'choosing' })
  const key = useRef(crypto.randomUUID())
  const poses = CAST_POSES.filter((pose) => drawings[pose])
  const look = { kind, isCut: isCut && kind === 'character', placing }

  async function open(files: readonly File[], only?: CastPose) {
    const taken = [...(addTo?.poses ?? []), ...poses]
    const [first] = files
    if (!first) return
    const chosen =
      kind === 'place' ? { neutral: first } : only ? { [only]: first } : sortByPose(files, taken)
    setStatus({ step: 'opening' })
    try {
      const opened = await Promise.all(
        Object.entries(chosen).map(async ([pose, file]) => [pose, await openDrawing(file)]),
      )
      setDrawings((now) => ({ ...now, ...Object.fromEntries(opened) }))
      setStatus({ step: 'choosing' })
    } catch {
      setStatus({ step: 'unreadable' })
    }
  }

  const drop = (pose: CastPose) =>
    setDrawings(({ [pose]: _, ...others }) => others as typeof drawings)

  /** Its id once every expression is there. Trying again goes on with the same picture. */
  async function save(): Promise<string | null> {
    setStatus({ step: 'saving', done: 0, total: poses.length })
    try {
      const { name, artist } = details
      const id = addTo?.id ?? (await addPicture({ kind, name, artist, mine: true }, key.current))
      for (const [index, pose] of poses.entries()) {
        await uploadPose(id, pose, await fileOf(drawings[pose] as Drawing, look))
        setStatus({ step: 'saving', done: index + 1, total: poses.length })
      }
      return id
    } catch (error) {
      const isFull = error instanceof SaveRejected && error.status === 409
      setStatus({ step: isFull ? 'full' : 'failed' })
      return null
    }
  }

  return {
    drawings,
    poses,
    look,
    setPlacing,
    isCut,
    setCut,
    details,
    setDetails,
    status,
    open,
    drop,
    save,
  }
}
export type Import = ReturnType<typeof useImport>
