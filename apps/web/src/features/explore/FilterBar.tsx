import { type CatalogSummaryItem, STORY_FORMATS, type StoryFormat } from '@ep/contracts'
import { useTranslation } from 'react-i18next'

export type StyleFilter = 'all' | 'illustrated' | 'stickman' | 'pixel' | '3d' | 'living'
export type DiffFilter = 'all' | 'easy' | 'mid' | 'hard'
export type LenFilter = 'all' | 'short' | 'mid' | 'long'
export type PlayFilter = 'all' | 'solo' | 'multi'

export interface ExploreFilters {
  style: StyleFilter
  format: 'all' | StoryFormat
  diff: DiffFilter
  len: LenFilter
  play: PlayFilter
}

export const EMPTY_FILTERS: ExploreFilters = {
  style: 'all',
  format: 'all',
  diff: 'all',
  len: 'all',
  play: 'all',
}

const VALID_STYLES = new Set<StyleFilter>([
  'all',
  'illustrated',
  'stickman',
  'pixel',
  '3d',
  'living',
])
const VALID_DIFFS = new Set<DiffFilter>(['all', 'easy', 'mid', 'hard'])
const VALID_LENS = new Set<LenFilter>(['all', 'short', 'mid', 'long'])
const VALID_PLAYS = new Set<PlayFilter>(['all', 'solo', 'multi'])
const VALID_FORMATS = new Set<string>(STORY_FORMATS)

export function readExploreFilters(params: URLSearchParams): ExploreFilters {
  const s = (params.get('style') ?? 'all') as StyleFilter
  const f = params.get('format') ?? 'all'
  const d = (params.get('diff') ?? 'all') as DiffFilter
  const l = (params.get('len') ?? 'all') as LenFilter
  const p = (params.get('play') ?? 'all') as PlayFilter
  return {
    style: VALID_STYLES.has(s) ? s : 'all',
    format: VALID_FORMATS.has(f) ? (f as StoryFormat) : 'all',
    diff: VALID_DIFFS.has(d) ? d : 'all',
    len: VALID_LENS.has(l) ? l : 'all',
    play: VALID_PLAYS.has(p) ? p : 'all',
  }
}

export function countActiveFilters(filters: ExploreFilters): number {
  let n = 0
  if (filters.style !== 'all') n += 1
  if (filters.format !== 'all') n += 1
  if (filters.diff !== 'all') n += 1
  if (filters.len !== 'all') n += 1
  if (filters.play !== 'all') n += 1
  return n
}

export function applyExploreFilters(
  items: readonly CatalogSummaryItem[],
  filters: ExploreFilters,
): CatalogSummaryItem[] {
  return items.filter((item) => {
    if (filters.style !== 'all') {
      const vs = item.visualStyle ?? 'portrait'
      if (filters.style === 'illustrated' && vs !== 'portrait') return false
      if (filters.style === 'stickman' && vs !== 'stickman-2d' && vs !== 'custom-2d') return false
      if (filters.style === 'pixel' && vs !== 'pixel-2d') return false
      if (filters.style === '3d' && vs !== 'blocky-3d' && vs !== 'model-3d') return false
      if (filters.style === 'living' && vs !== 'living-portrait' && vs !== 'model-3d') return false
    }
    if (filters.format !== 'all') {
      if ((item.format ?? 'anime-vn') !== filters.format) return false
    }
    if (filters.diff !== 'all') {
      if (filters.diff === 'easy' && item.difficulty > 2) return false
      if (filters.diff === 'mid' && item.difficulty !== 3) return false
      if (filters.diff === 'hard' && item.difficulty < 4) return false
    }
    if (filters.len !== 'all') {
      if (filters.len === 'short' && item.minutes > 4) return false
      if (filters.len === 'mid' && (item.minutes < 5 || item.minutes > 8)) return false
      if (filters.len === 'long' && item.minutes < 9) return false
    }
    if (filters.play !== 'all') {
      const isMulti = item.playModes.includes('party') || item.playModes.includes('online')
      if (filters.play === 'multi' && !isMulti) return false
      if (filters.play === 'solo' && !item.playModes.includes('solo')) return false
    }
    return true
  })
}

const STYLE_OPTIONS: readonly StyleFilter[] = [
  'all',
  'illustrated',
  'stickman',
  'pixel',
  '3d',
  'living',
]
const DIFF_OPTIONS: readonly DiffFilter[] = ['all', 'easy', 'mid', 'hard']
const LEN_OPTIONS: readonly LenFilter[] = ['all', 'short', 'mid', 'long']
const PLAY_OPTIONS: readonly PlayFilter[] = ['all', 'solo', 'multi']

function FilterRow<T extends string>({
  label,
  value,
  options,
  labelOf,
  onChange,
}: {
  label: string
  value: T
  options: readonly T[]
  labelOf: (opt: T) => string
  onChange: (next: T) => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="min-w-20 font-display text-caption font-bold text-cream-dim">{label}</span>
      <div className="flex flex-wrap gap-1.5">
        {options.map((opt) => {
          const active = opt === value
          return (
            <button
              key={opt}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(opt)}
              className={`min-h-8 cursor-pointer rounded-pill border px-3 py-1 font-display text-caption font-bold transition-colors focus-visible:outline-2 focus-visible:outline-cream ${
                active
                  ? 'border-marquee bg-marquee text-ink'
                  : 'border-cream/15 bg-ink text-cream-dim hover:border-cream/40 hover:text-cream'
              }`}
            >
              {labelOf(opt)}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function FilterBar({
  filters,
  onChange,
  onClear,
  resultCount,
}: {
  filters: ExploreFilters
  onChange: (patch: Partial<ExploreFilters>) => void
  onClear: () => void
  resultCount: number
}) {
  const { t } = useTranslation()
  const activeCount = countActiveFilters(filters)
  return (
    <section
      aria-label={t('pages.explore.filter.title')}
      className="flex flex-col gap-3 rounded-card border-2 border-cream/15 bg-ink-soft/90 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cream/10 pb-2.5">
        <span className="font-display text-label font-black text-cream">
          {t('pages.explore.filter.title')}
          <span className="ml-2 font-mono text-caption font-normal text-cream-dim">
            ({t('pages.explore.count', { count: resultCount })})
          </span>
        </span>
        {activeCount > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="cursor-pointer font-display text-caption font-bold text-marquee hover:underline focus-visible:outline-2 focus-visible:outline-cream"
          >
            {t('pages.explore.filter.clear')}
          </button>
        )}
      </div>
      <FilterRow
        label={t('pages.explore.filter.styleLabel')}
        value={filters.style}
        options={STYLE_OPTIONS}
        labelOf={(opt) => t(`pages.explore.filter.style.${opt}`)}
        onChange={(style) => onChange({ style })}
      />
      <FilterRow
        label={t('pages.explore.filter.formatLabel')}
        value={filters.format}
        options={['all', ...STORY_FORMATS] as const}
        labelOf={(opt) => t(`pages.explore.filter.format.${opt}`)}
        onChange={(format) => onChange({ format })}
      />
      <FilterRow
        label={t('pages.explore.filter.diffLabel')}
        value={filters.diff}
        options={DIFF_OPTIONS}
        labelOf={(opt) => t(`pages.explore.filter.diff.${opt}`)}
        onChange={(diff) => onChange({ diff })}
      />
      <FilterRow
        label={t('pages.explore.filter.lenLabel')}
        value={filters.len}
        options={LEN_OPTIONS}
        labelOf={(opt) => t(`pages.explore.filter.len.${opt}`)}
        onChange={(len) => onChange({ len })}
      />
      <FilterRow
        label={t('pages.explore.filter.playLabel')}
        value={filters.play}
        options={PLAY_OPTIONS}
        labelOf={(opt) => t(`pages.explore.filter.play.${opt}`)}
        onChange={(play) => onChange({ play })}
      />
    </section>
  )
}
