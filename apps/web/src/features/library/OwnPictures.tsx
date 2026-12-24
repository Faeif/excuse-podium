import { assetUrl } from '@ep/assets'
import { CAST_POSES, type OwnPicture, ownAsset, type PictureKind } from '@ep/contracts'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { loginPath } from '../entry/returnPath.ts'
import { DrawDialog } from './DrawDialog.tsx'
import { ImportDialog } from './ImportDialog.tsx'
import { removePicture, setStyle, type useLibrary } from './libraryApi.ts'

interface OwnPicturesProps {
  kind: PictureKind
  library: ReturnType<typeof useLibrary>
  search: string
  value?: string | undefined
  /** Without this they are only shown and looked after. */
  onPick?: (asset: string, name: string) => void
}

/** What somebody brought themselves, and the way to bring more. */
export function OwnPictures({ kind, library, search, value, onPick }: OwnPicturesProps) {
  const { t } = useTranslation('studio')
  const [importing, setImporting] = useState<'new' | OwnPicture | null>(null)
  const [drawing, setDrawing] = useState<'new' | OwnPicture | null>(null)
  const { state, refresh } = library
  if (state === 'signed-out')
    return (
      <div className="flex flex-col items-center gap-3 py-10 text-center">
        <p className="text-body">{t('own.signIn')}</p>
        <Link
          href={loginPath(onPick ? '/create/new' : '/library')}
          className={buttonClass('secondary')}
        >
          {t('publish.signInCta')}
        </Link>
      </div>
    )
  if (state === 'loading') return <p role="status">{t('own.loading')}</p>
  if (state === 'failed')
    return (
      <div role="alert" className="flex flex-col items-center gap-3 py-10">
        <p>{t('own.loadFailed')}</p>
        <Button onClick={() => void refresh()}>{t('save.retry')}</Button>
      </div>
    )
  const shown = state.pictures.filter((own) => own.kind === kind && own.name.includes(search))
  const styles = state.pictures.filter(({ isStyle }) => isStyle).length
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setDrawing('new')}>{t(`draw.open.${kind}`)}</Button>
          <Button variant="secondary" onClick={() => setImporting('new')}>
            {t(`own.bring.${kind}`)}
          </Button>
        </div>
        <p className="text-caption text-cream-dim">
          {t('own.used', { used: state.used, limit: state.limit })}
        </p>
      </div>
      {!onPick && state.styles > 0 && shown.length > 0 && (
        <p className="max-w-2xl text-label text-cream-dim">
          {t('own.styleHint', { used: styles, limit: state.styles })}
        </p>
      )}
      {shown.length === 0 && (
        <p className="py-8 text-center text-body text-cream-dim">
          {t(search ? 'pick.nothing' : `own.none.${kind}`)}
        </p>
      )}
      <ul
        className={`grid min-h-0 flex-1 content-start gap-3 overflow-y-auto p-1 ${kind === 'place' ? 'grid-cols-2 md:grid-cols-4' : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-5'}`}
      >
        {shown.map((own) => (
          <OwnTile
            key={own.id}
            own={own}
            isChosen={ownAsset(own.id, kind) === value}
            onPick={onPick && (() => onPick(ownAsset(own.id, kind), own.name))}
            canBeStyle={!onPick && state.styles > 0 && (own.isStyle || styles < state.styles)}
            onAddPoses={(by) => (by === 'ai' ? setDrawing(own) : setImporting(own))}
            onChanged={() => void refresh()}
          />
        ))}
      </ul>
      {drawing && (
        <DrawDialog
          kind={kind}
          hasOwnStyle={state.styles > 0 && styles > 0}
          {...(drawing !== 'new' && { from: drawing })}
          {...(onPick && { onPick })}
          onDrawn={() => void refresh()}
          onClose={() => setDrawing(null)}
        />
      )}
      {importing && (
        <ImportDialog
          kind={kind}
          {...(importing !== 'new' && { addTo: importing })}
          onClose={() => setImporting(null)}
          onSaved={async (asset, name) => {
            await refresh()
            if (importing === 'new') onPick?.(asset, name)
          }}
        />
      )}
    </>
  )
}

interface OwnTileProps {
  own: OwnPicture
  isChosen: boolean
  onPick: (() => void) | undefined
  canBeStyle: boolean
  onAddPoses: (by: 'ai' | 'hand') => void
  onChanged: () => void
}

type Leaving = 'no' | 'asked' | 'removing' | 'failed' | { usedIn: string[] }

function OwnTile({ own, isChosen, onPick, canBeStyle, onAddPoses, onChanged }: OwnTileProps) {
  const { t } = useTranslation('studio')
  const [leaving, setLeaving] = useState<Leaving>('no')
  const remove = async () => {
    const isSure = typeof leaving === 'object'
    setLeaving('removing')
    try {
      const usedIn = await removePicture(own.id, isSure)
      if (usedIn) return setLeaving({ usedIn })
      onChanged()
    } catch {
      setLeaving('failed')
    }
  }
  const isPlace = own.kind === 'place'
  const canGrow = !isPlace && own.poses.length < CAST_POSES.length
  return (
    <li className="flex flex-col gap-1">
      <button
        type="button"
        aria-pressed={isChosen}
        disabled={!onPick}
        onClick={onPick}
        className="disabled:cursor-default disabled:hover:border-ink flex w-full cursor-pointer flex-col overflow-hidden rounded-md border-3 border-ink bg-ink text-left hover:border-cream focus-visible:outline-3 focus-visible:outline-cream aria-pressed:border-marquee"
      >
        <img
          src={assetUrl(ownAsset(own.id, own.kind), 512)}
          alt=""
          className={isPlace ? 'aspect-video w-full object-cover' : 'aspect-square w-full bg-cream'}
        />
        <span className="w-full truncate px-2 py-1.5 font-display text-caption font-bold">
          {own.name}
        </span>
      </button>
      {leaving === 'no' ? (
        <div className="flex flex-wrap">
          {canBeStyle && <StyleSwitch own={own} onChanged={onChanged} />}
          {canGrow && !own.isDrawn && (
            <Button size="sm" variant="ghost" onClick={() => onAddPoses('hand')}>
              {t('own.morePoses')}
            </Button>
          )}
          {canGrow && (own.isDrawn || own.isStyle) && (
            <Button size="sm" variant="ghost" onClick={() => onAddPoses('ai')}>
              {t(own.isDrawn ? 'own.morePoses' : 'own.morePosesByAi')}
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            aria-label={t('own.removeNamed', { name: own.name })}
            onClick={() => setLeaving('asked')}
          >
            {t('own.remove')}
          </Button>
        </div>
      ) : (
        <div role="alert" className="flex flex-col gap-1 rounded-md bg-ink p-2 text-caption">
          <p>
            {typeof leaving === 'object'
              ? t('own.usedIn', { titles: leaving.usedIn.join(', ') })
              : t(leaving === 'failed' ? 'own.removeFailed' : 'own.sure')}
          </p>
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant="danger"
              disabled={leaving === 'removing'}
              onClick={() => void remove()}
            >
              {t('own.remove')}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setLeaving('no')}>
              {t('own.keep')}
            </Button>
          </div>
        </div>
      )}
    </li>
  )
}

/** Pressing it is how somebody lets the AI see their picture, so it says so. */
function StyleSwitch({ own, onChanged }: { own: OwnPicture; onChanged: () => void }) {
  const { t } = useTranslation('studio')
  const [state, setState] = useState<'idle' | 'saving' | 'failed'>('idle')
  const change = async () => {
    setState('saving')
    try {
      await setStyle(own.id, !own.isStyle)
      setState('idle')
      onChanged()
    } catch {
      setState('failed')
    }
  }
  return (
    <>
      <Button
        size="sm"
        variant={own.isStyle ? 'secondary' : 'ghost'}
        aria-pressed={own.isStyle}
        aria-label={t('own.styleNamed', { name: own.name })}
        disabled={state === 'saving'}
        onClick={() => void change()}
      >
        {t(own.isStyle ? 'own.isStyle' : 'own.makeStyle')}
      </Button>
      {state === 'failed' && (
        <p role="alert" className="w-full text-caption text-marquee">
          {t('own.styleFailed')}
        </p>
      )}
    </>
  )
}
