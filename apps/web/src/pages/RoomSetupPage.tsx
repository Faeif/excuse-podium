import { RoomCode } from '@ep/contracts'
import { useTranslation } from 'react-i18next'
import { Link, useParams, useSearch } from 'wouter'
import { stages } from '../content.ts'
import { RoomSetup } from '../features/room-setup/RoomSetup.tsx'
import { Card, StageFrame } from '../ui/index.ts'

export function RoomSetupPage() {
  const { t } = useTranslation()
  const params = useParams<{ code: string }>()
  const stageId = new URLSearchParams(useSearch()).get('stage')
  const stage = stages.find((s) => s.spec.id === stageId) ?? stages[0]
  const code = RoomCode.safeParse(params.code?.toUpperCase())
  return (
    <StageFrame>
      <Card className="mx-auto flex max-w-2xl flex-col gap-4">
        <h1 className="font-display text-display">{t('pages.roomSetup.heading')}</h1>
        {stage && (
          <RoomSetup key={stage.spec.id} initialStage={stage.spec.id} previewCode={code.data} />
        )}
        <Link href="/episodes" className="min-h-11 underline">
          {t('common.back')}
        </Link>
      </Card>
    </StageFrame>
  )
}
