import {
  computeStoryBoardLayers,
  type StoryBlockNode,
  validateEpisodeReachability,
} from '@ep/contracts'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { Pill } from '../../ui/Pill.tsx'

export interface StoryBoardEditorProps {
  blocks: StoryBlockNode[]
  blockTitles: Record<string, string>
  onChange: (nextBlocks: StoryBlockNode[], nextTitles: Record<string, string>) => void
}

export function StoryBoardEditor({ blocks, blockTitles, onChange }: StoryBoardEditorProps) {
  const { t } = useTranslation('create')
  const validation = useMemo(() => validateEpisodeReachability(blocks), [blocks])
  const layers = useMemo(() => computeStoryBoardLayers(blocks), [blocks])
  const endings = useMemo(() => blocks.filter((b) => b.kind === 'ending'), [blocks])
  const deadEndSet = useMemo(
    () => new Set(validation.deadEndBlockIds),
    [validation.deadEndBlockIds],
  )

  const kindLabel = (kind: StoryBlockNode['kind']) => {
    switch (kind) {
      case 'narrator':
        return t('wizard.kindNarrator')
      case 'scene':
        return t('wizard.kindScene')
      case 'interlude':
        return t('wizard.kindInterlude')
      case 'branch':
        return t('wizard.kindBranch')
      case 'ending':
        return t('wizard.kindEnding')
    }
  }

  const addBlock = (kind: 'scene' | 'branch' | 'ending') => {
    if (blocks.length >= 16) return
    const nextNum = blocks.length + 1
    const id = `${kind}-${nextNum}`
    const defaultTarget = kind === 'ending' ? [] : endings[0] ? [endings[0].id] : []
    const newNode: StoryBlockNode = {
      id,
      kind,
      nextBlockIds:
        kind === 'branch' && endings.length >= 2
          ? [endings[0]?.id ?? id, endings[1]?.id ?? id]
          : defaultTarget,
      ...(kind === 'scene' ? { inputMode: 'simultaneous_clip' as const } : {}),
    }
    onChange([...blocks, newNode], {
      ...blockTitles,
      [id]: `${kindLabel(kind)} ${nextNum}`,
    })
  }

  const removeBlock = (id: string) => {
    const filtered = blocks
      .filter((b) => b.id !== id)
      .map((b) => ({
        ...b,
        nextBlockIds: b.nextBlockIds.filter((tId) => tId !== id),
      }))
    const nextTitles = { ...blockTitles }
    delete nextTitles[id]
    onChange(filtered, nextTitles)
  }

  const updateNext = (id: string, targetIdx: number, targetId: string) => {
    const updated = blocks.map((b) => {
      if (b.id !== id) return b
      const nextIds = [...b.nextBlockIds]
      if (!targetId) {
        nextIds.splice(targetIdx, 1)
      } else {
        nextIds[targetIdx] = targetId
      }
      return { ...b, nextBlockIds: [...new Set(nextIds.filter(Boolean))] }
    })
    onChange(updated, blockTitles)
  }

  const quickFixConnectEnding = (id: string) => {
    const firstEnding = endings[0]
    if (!firstEnding) {
      const endingId = `ending-${blocks.length + 1}`
      const nextBlocks: StoryBlockNode[] = [
        ...blocks.map((b) => (b.id === id ? { ...b, nextBlockIds: [endingId] } : b)),
        { id: endingId, kind: 'ending', nextBlockIds: [] },
      ]
      onChange(nextBlocks, { ...blockTitles, [endingId]: t('wizard.kindEnding') })
      return
    }
    const updated = blocks.map((b) => (b.id === id ? { ...b, nextBlockIds: [firstEnding.id] } : b))
    onChange(updated, blockTitles)
  }

  const hasBranch = blocks.some((b) => b.kind === 'branch')

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-title font-extrabold text-cream">
            {t('wizard.boardHeading')}
          </h3>
          <p className="text-small text-cream-dim">{t('wizard.boardSubtitle')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => addBlock('scene')}>
            {t('wizard.addScene')}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={hasBranch}
            onClick={() => addBlock('branch')}
          >
            {t('wizard.addBranch')}
          </Button>
          <Button size="sm" variant="secondary" onClick={() => addBlock('ending')}>
            {t('wizard.addEnding')}
          </Button>
        </div>
      </div>

      {/* Live compiler-grade validation rail */}
      <div
        role="status"
        className={`rounded-md border-2 px-4 py-3 ${
          validation.valid ? 'border-saved bg-ink text-saved' : 'border-onair bg-ink text-onair'
        }`}
      >
        <p className="font-display text-label font-extrabold">
          {validation.valid
            ? t('wizard.validationOk', { count: validation.reachableEndings.length })
            : t('wizard.validationErrors', { count: validation.errors.length })}
        </p>
        {!validation.valid && (
          <ul className="mt-1 list-disc pl-5 text-small text-cream">
            {validation.errors.slice(0, 4).map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        )}
      </div>

      {/* Auto-layered topological DAG columns */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        {layers.map((column, colIdx) => (
          <div key={column.map((n) => n.id).join(',')} className="flex flex-col gap-3">
            <span className="font-display text-caption font-bold uppercase text-cream-dim">
              #{colIdx + 1}
            </span>
            {column.map((node) => {
              const isBroken = deadEndSet.has(node.id)
              const slotCount = node.kind === 'ending' ? 0 : node.kind === 'branch' ? 2 : 1
              return (
                <Card
                  key={node.id}
                  variant="surface"
                  className={`flex flex-col gap-2.5 p-3 ${
                    isBroken ? 'border-onair' : 'border-ink-soft'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Pill
                      tone={
                        node.kind === 'ending'
                          ? 'saved'
                          : node.kind === 'branch'
                            ? 'marquee'
                            : 'logic'
                      }
                    >
                      {kindLabel(node.kind)}
                    </Pill>
                    {blocks[0]?.id !== node.id && (
                      <button
                        type="button"
                        onClick={() => removeBlock(node.id)}
                        className="cursor-pointer font-display text-micro font-bold text-cream-dim hover:text-onair"
                      >
                        {t('wizard.removeBlock')}
                      </button>
                    )}
                  </div>

                  <input
                    value={blockTitles[node.id] ?? node.id}
                    aria-label={node.id}
                    onChange={(e) =>
                      onChange(blocks, { ...blockTitles, [node.id]: e.target.value })
                    }
                    className="min-h-10 rounded-md border border-ink-soft bg-ink px-2.5 py-1.5 text-small font-bold text-cream focus-visible:border-marquee focus-visible:outline-none"
                  />

                  {(slotCount === 2
                    ? (['a', 'b'] as const)
                    : slotCount === 1
                      ? (['a'] as const)
                      : []
                  ).map((slotKey, slotIdx) => (
                    <label
                      key={`${node.id}-next-${slotKey}`}
                      className="flex flex-col gap-1 text-micro text-cream-dim"
                    >
                      <span>{t('wizard.connectTo')}</span>
                      <select
                        value={node.nextBlockIds[slotIdx] ?? ''}
                        onChange={(e) => updateNext(node.id, slotIdx, e.target.value)}
                        className="min-h-10 rounded-md border border-ink-soft bg-ink px-2 py-1 text-small text-cream"
                      >
                        <option value="">—</option>
                        {blocks
                          .filter((candidate) => candidate.id !== node.id)
                          .map((candidate) => (
                            <option key={candidate.id} value={candidate.id}>
                              {blockTitles[candidate.id] ?? candidate.id}
                            </option>
                          ))}
                      </select>
                    </label>
                  ))}

                  {isBroken && node.kind !== 'ending' && (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => quickFixConnectEnding(node.id)}
                    >
                      {t('wizard.quickFixEnding')}
                    </Button>
                  )}
                </Card>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}
