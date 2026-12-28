import { type FormEvent, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { moveOf, stepsOf } from '../../stage/effects/moveSets.ts'
import { Button } from '../../ui/Button.tsx'
import { Input } from '../../ui/Field.tsx'
import { SaveRejected } from '../create/savedEpisodes.ts'
import { addMove, ownIn, removeMove } from '../library/libraryApi.ts'
import { OwnList } from './OwnList.tsx'
import { useStudioContext } from './studioContext.ts'
import { useMover } from './useMover.ts'

type Keeping = 'no' | 'naming' | 'saving' | 'failed' | 'full'

/** Moves somebody made and kept, for any character in any story. */
export function OwnMoves() {
  const { t } = useTranslation('studio')
  const { spot, library } = useStudioContext()
  const { mover, move, stands, frames, isMoved, setMove, goTo } = useMover()
  const [keeping, setKeeping] = useState<Keeping>('no')
  const [name, setName] = useState('')
  const key = useRef(crypto.randomUUID())
  const { moves } = ownIn(library.state)
  if (library.state === 'signed-out' || (moves.length === 0 && !isMoved)) return null

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setKeeping('saving')
    try {
      const jerky = move.jerky ?? false
      await addMove({ name, steps: stepsOf(move, stands), jerky }, key.current)
      key.current = crypto.randomUUID()
      setName('')
      setKeeping('no')
      await library.refresh()
    } catch (error) {
      setKeeping(error instanceof SaveRejected && error.status === 409 ? 'full' : 'failed')
    }
  }
  const remove = async (id: string) => {
    await removeMove(id).catch(() => null)
    await library.refresh()
  }
  return (
    <div className="min-w-0">
      <OwnList
        label={t('moves.own')}
        items={moves}
        onPick={(own) => {
          setMove(mover, moveOf(own, { who: mover, stands, frames }))
          goTo({ replay: spot.replay + 1 })
        }}
        onRemove={(id) => void remove(id)}
      />
      {isMoved && keeping === 'no' && (
        <Button size="sm" variant="secondary" onClick={() => setKeeping('naming')} className="mt-2">
          {t('moves.keep')}
        </Button>
      )}
      {keeping !== 'no' && (
        <form onSubmit={(event) => void save(event)} className="mt-2 flex items-center gap-2">
          <Input
            value={name}
            required
            maxLength={40}
            aria-label={t('moves.keepName')}
            placeholder={t('moves.keepName')}
            onChange={(event) => setName(event.target.value)}
          />
          <Button type="submit" size="sm" disabled={keeping === 'saving' || !name.trim()}>
            {t('moves.keepSave')}
          </Button>
        </form>
      )}
      {(keeping === 'failed' || keeping === 'full') && (
        <p role="alert" className="mt-1 text-caption font-bold text-onair">
          {t(`moves.keep_${keeping}`)}
        </p>
      )}
    </div>
  )
}
