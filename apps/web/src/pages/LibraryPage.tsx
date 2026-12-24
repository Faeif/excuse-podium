import { PictureKind } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { useLibrary } from '../features/library/libraryApi.ts'
import { OwnClips } from '../features/library/OwnClips.tsx'
import { OwnPictures } from '../features/library/OwnPictures.tsx'
import { PictureBoard } from '../features/library/PictureBoard.tsx'
import { updatePreferences, usePreferences } from '../features/settings/preferencesStore.ts'
import { useSession } from '../lib/auth-client.ts'
import { Choice } from '../ui/Choice.tsx'
import { StageFrame } from '../ui/index.ts'

export function LibraryPage() {
  const { data: session, isPending } = useSession()
  // Only once it is known who this is, so that nobody is asked to sign in who already has.
  return (
    <StageFrame>
      <Shelves signedIn={isPending ? undefined : Boolean(session?.user)} />
    </StageFrame>
  )
}

function Shelves({ signedIn }: { signedIn: boolean | undefined }) {
  const { t } = useTranslation('studio')
  const library = useLibrary(signedIn)
  const { libraryLook } = usePreferences()
  const isBoard = libraryLook === 'board' && typeof library.state === 'object'
  const kinds = typeof library.state === 'object' ? PictureKind.options : (['character'] as const)
  return (
    <div className="flex flex-col gap-10">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-display font-black text-balance italic sm:text-hero">
          {t('own.heading.page')}
        </h1>
        <p className="max-w-2xl text-lead text-cream-dim">{t('own.intro')}</p>
        {typeof library.state === 'object' && (
          <div className="self-start">
            <Choice
              label={t('board.look')}
              value={libraryLook}
              options={(['shelves', 'board'] as const).map((value) => ({
                value,
                label: t(`board.as.${value}`),
              }))}
              onPick={(value) => updatePreferences({ libraryLook: value })}
            />
          </div>
        )}
      </header>
      {isBoard && typeof library.state === 'object' && (
        <PictureBoard library={library.state} onChanged={() => void library.refresh()} />
      )}
      {!isBoard &&
        kinds.map((kind) => (
          <section key={kind} aria-labelledby={`own-${kind}`} className="flex flex-col gap-4">
            <h2 id={`own-${kind}`} className="font-display text-heading font-black italic">
              {t(`own.shelf.${kind}`)}
            </h2>
            <OwnPictures kind={kind} library={library} search="" />
          </section>
        ))}
      {typeof library.state === 'object' && (
        <section aria-labelledby="own-clips" className="flex flex-col gap-4">
          <h2 id="own-clips" className="font-display text-heading font-black italic">
            {t('clip.shelf')}
          </h2>
          <OwnClips clips={library.state.clips} onChanged={() => void library.refresh()} />
        </section>
      )}
    </div>
  )
}
